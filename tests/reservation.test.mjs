import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { validateConfig, selectVastOffers, catalogMatches, createVastClient, reserveOnce, runWatcher } from '../src/reservation.mjs';

const env = { VAST_API_KEY: 'secret-test-token', VAST_ACCOUNT_ID: '42' };
const raw = (extra = {}) => ({ sources: ['vast'], gpuModels: ['RTX 4090', 'H100 SXM'], minGpus: 1, maxGpus: 2,
  maxHourlyUsd: 2, diskGb: 20, apiKeyEnv: 'VAST_API_KEY', accountEnv: 'VAST_ACCOUNT_ID',
  image: 'ubuntu:22.04', acknowledgeAdditionalCosts: true, ...extra });
const offer = (extra = {}) => ({ id: 101, gpu_name: 'RTX_4090', num_gpus: 1, dph_total: 0.7,
  storage_cost: 0.1, disk_space: 100, rentable: true, rented: false, verification: 'verified', is_bid: false, ...extra });
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
function clock() { let time = 0; const waits = []; return { now: () => time, waits, sleep: async ms => { waits.push(ms); time += ms; } }; }
async function workspace(t) { const dir = await mkdtemp(join(tmpdir(), 'gpu-reservation-')); t.after(() => rm(dir, { recursive: true, force: true })); return join(dir, 'reservation.jsonl'); }

test('execute is off by default; config cannot opt in, and required fields fail closed', () => {
  assert.equal(validateConfig(raw(), { env }).execute, false);
  assert.throws(() => validateConfig(raw({ execute: true }), { env }), /config/i);
  for (const field of ['maxHourlyUsd', 'maxGpus', 'minGpus', 'diskGb', 'image', 'accountEnv', 'apiKeyEnv', 'acknowledgeAdditionalCosts']) {
    const config = raw(); delete config[field];
    assert.throws(() => validateConfig(config, { execute: true, env }), /required/i, field);
  }
  assert.throws(() => validateConfig(raw(), { execute: true, env: {} }), /environment/i);
  assert.throws(() => validateConfig(raw({ sources: ['catalog'] }), { execute: true, env }), /vast/i);
});

test('invalid bounds and plaintext secrets are rejected', () => {
  for (const extra of [{ maxHourlyUsd: 0 }, { maxHourlyUsd: '2' }, { maxGpus: 0 }, { maxGpus: 33 },
    { minGpus: 3 }, { pollIntervalMs: 1 }, { maxWaitMs: Infinity }, { maxRetries: 9 }, { maxPolls: 0 }, { token: 'secret' }]) {
    assert.throws(() => validateConfig(raw(extra), { env }));
  }
});

test('selection checks total offer budget, disk, model, availability and GPU bounds locally', () => {
  const c = validateConfig(raw(), { env });
  const selected = selectVastOffers([offer({ id: 9, dph_total: 1.9, storage_cost: 10 }),
    offer({ id: 8, num_gpus: 4 }), offer({ id: 7, rentable: false }), offer({ id: 6, gpu_name: 'A100' }),
    offer({ id: 5, disk_space: 1 }), offer({ id: 4, verification: 'unverified' }),
    offer({ id: 3, is_bid: true }), offer({ id: 2, dph_total: 0.6, num_gpus: 2 }), offer()], c);
  assert.deepEqual(selected.map(x => x.id), [2, 101]);
  assert.ok(selected[0].hourlyUsd > 0.6 && selected[0].hourlyUsd < 0.61);
});

test('unknown, string, fractional GPU counts and unknown prices never become executable', () => {
  const c = validateConfig(raw(), { env });
  for (const count of [undefined, null, '1', 0, -1, 1.5, NaN]) assert.deepEqual(selectVastOffers([offer({ num_gpus: count })], c), []);
  for (const cost of [undefined, null, '0.1', -1, NaN]) assert.deepEqual(selectVastOffers([offer({ storage_cost: cost })], c), []);
});

test('minimum memory defaults off and rejects invalid configuration', () => {
  const c = validateConfig(raw(), { env });
  assert.equal(c.minMemoryGb, 0);
  assert.equal(selectVastOffers([offer()], c).length, 1);
  for (const value of [null, '24', -1, NaN, Infinity]) {
    assert.throws(() => validateConfig(raw({ minMemoryGb: value }), { env }), /config/i);
  }
});

test('live minimum memory uses explicit per-GPU data and a strict 1024 boundary', () => {
  const c = validateConfig(raw({ minMemoryGb: 24 }), { env });
  assert.equal(selectVastOffers([offer({ gpu_ram: 24576 })], c).length, 1);
  assert.equal(selectVastOffers([offer({ gpu_ram: 25000 })], c).length, 1);
  for (const memory of [undefined, null, '24576', NaN, Infinity, 0, -1, 24000, 24575, 12288]) {
    assert.deepEqual(selectVastOffers([offer({ gpu_ram: memory, num_gpus: 2, gpu_total_ram: 49152 })], c), []);
  }
});

test('catalog minimum memory never infers capacity from model or accepts unknown memory', () => {
  const data = { offers: [undefined, null, '24', NaN, Infinity, 0, -1, 23.99, 24, 48].map((memory, id) =>
    ({ id, gpu: 'RTX 4090', memory, gpuCount: 1 })) };
  const c = validateConfig(raw({ minMemoryGb: 24 }), { env });
  assert.deepEqual(catalogMatches(data, c).map(o => o.id), [8, 9]);
  assert.equal(catalogMatches(data, validateConfig(raw(), { env })).length, 10);
});

test('live search sends the memory threshold and creation rechecks changed memory', async t => {
  const c = validateConfig(raw({ minMemoryGb: 24, stateFile: await workspace(t) }), { execute: true, env });
  const client = createVastClient({ config: c, token: 'test', ...clock(), fetchImpl: async url => {
    const q = JSON.parse(new URL(url).searchParams.get('q'));
    assert.deepEqual(q.gpu_ram, { gte: 24576 });
    return json({ offers: [] });
  } });
  await client.search();
  let creates = 0;
  await assert.rejects(reserveOnce({ config: c, env,
    candidate: selectVastOffers([offer({ gpu_ram: 24576 })], c)[0],
    client: { account: async () => ({ id: 42 }), search: async () => [offer({ gpu_ram: 24575 })],
      create: async () => { creates++; } }
  }), /available|budget/i);
  assert.equal(creates, 0);
});

test('multi-provider catalog stays a snapshot and unknown counts remain unknown', () => {
  const matches = catalogMatches({ offers: [
    { id: 'a', provider: 'A', gpu: 'RTX 4090', gpuCount: null, hourly: 2, currency: 'CNY', providerUrl: 'https://example.com' },
    { id: 'b', provider: 'B', gpu: 'H100 SXM', gpuCount: 8, hourly: 3, currency: 'USD' },
    { id: 'c', provider: 'C', gpu: 'A100' }
  ] }, validateConfig(raw(), { env }));
  assert.equal(matches.length, 1);
  assert.equal(matches[0].gpuCount, null);
  assert.equal(matches[0].executable, false);
  assert.equal(matches[0].inventoryKind, 'catalog-snapshot');
  assert.equal(matches[0].currency, 'CNY');
});

test('GET 429 honors Retry-After and uses bounded retries with auth only in header', async () => {
  const timer = clock(); let calls = 0;
  const c = validateConfig(raw({ maxRetries: 1 }), { env });
  const client = createVastClient({ config: c, token: env.VAST_API_KEY, ...timer, fetchImpl: async (url, options) => {
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer secret-test-token');
    assert.ok(!url.includes('secret-test-token'));
    const q = JSON.parse(new URL(url).searchParams.get('q')); assert.equal(q.allocated_storage, 20);
    return ++calls === 1 ? json({}, 429, { 'Retry-After': '30' }) : json({ offers: [offer()] });
  } });
  assert.equal((await client.search()).length, 1);
  assert.equal(calls, 2); assert.ok(timer.waits.reduce((a, b) => a + b, 0) >= 30000);
});

test('GET retry exhaustion, date Retry-After and deadline never cause busy looping', async () => {
  const timer = clock(); let calls = 0;
  const c = validateConfig(raw({ maxRetries: 2 }), { env });
  const client = createVastClient({ config: c, token: 'test', ...timer, deadline: 25000,
    fetchImpl: async () => { calls++; return json({}, 429, { 'Retry-After': new Date(60000).toUTCString() }); } });
  await assert.rejects(client.search(), /deadline/i); assert.equal(calls, 1);
  const exhausted = createVastClient({ config: c, token: 'test', ...clock(), fetchImpl: async () => { calls++; return json({}, 503); } });
  await assert.rejects(exhausted.search(), /HTTP 503/); assert.equal(calls, 4);
});

test('dry run does not inspect account or create even with complete credentials', async () => {
  let creates = 0;
  const result = await reserveOnce({ config: validateConfig(raw(), { env }), candidate: offer(),
    client: { create: async () => { creates++; } } });
  assert.equal(result.status, 'dry-run'); assert.equal(creates, 0);
});

test('concurrent reservations and later restarts create at most once using durable journal', async t => {
  const stateFile = await workspace(t); const c = validateConfig(raw({ stateFile }), { execute: true, env });
  let creates = 0;
  const client = { account: async () => ({ id: 42 }), search: async () => [offer()], create: async () => { creates++; return { success: true, new_contract: 999 }; } };
  const args = { config: c, candidate: selectVastOffers([offer()], c)[0], client, env };
  const results = await Promise.allSettled([reserveOnce(args), reserveOnce(args)]);
  assert.equal(creates, 1); assert.equal(results.filter(x => x.status === 'fulfilled').length, 1);
  await assert.rejects(reserveOnce(args), /journal|review/i);
  const journal = await readFile(stateFile, 'utf8'); assert.match(journal, /999/); assert.ok(!journal.includes(env.VAST_API_KEY));
});

test('lost create response is uncertain, never retries, and blocks restart', async t => {
  const stateFile = await workspace(t); const c = validateConfig(raw({ stateFile }), { execute: true, env });
  let puts = 0; const timer = clock();
  const client = createVastClient({ config: c, token: 'test', ...timer, fetchImpl: async (url, options) => {
    if (options.method === 'PUT') { puts++; throw new Error('secret-test-token response lost'); }
    return url.includes('/users/current') ? json({ id: 42 }) : json({ offers: [offer()] });
  } });
  const args = { config: c, candidate: selectVastOffers([offer()], c)[0], client, env };
  await assert.rejects(reserveOnce(args), error => error.code === 'CREATE_UNCERTAIN' && !error.message.includes(env.VAST_API_KEY));
  await assert.rejects(reserveOnce(args), /journal|review/i); assert.equal(puts, 1);
  assert.match(await readFile(stateFile, 'utf8'), /uncertain/);
});

test('account mismatch and changed price prevent creation', async t => {
  const c = validateConfig(raw({ stateFile: await workspace(t) }), { execute: true, env }); let creates = 0;
  const client = { account: async () => ({ id: 43 }), search: async () => [offer()], create: async () => { creates++; } };
  const args = { config: c, candidate: selectVastOffers([offer()], c)[0], client, env };
  await assert.rejects(reserveOnce(args), /account/i);
  client.account = async () => ({ id: 42 }); client.search = async () => [offer({ dph_total: 20 })];
  await assert.rejects(reserveOnce(args), /available|budget/i); assert.equal(creates, 0);
});

test('PUT 429 is not retried and successful creation requires a contract id', async t => {
  for (const response of [() => json({}, 429), () => json({ success: true })]) {
    const c = validateConfig(raw({ stateFile: await workspace(t) }), { execute: true, env }); let puts = 0;
    const client = createVastClient({ config: c, token: 'test', ...clock(), fetchImpl: async (url, options) => {
      if (options.method === 'PUT') { puts++; const body = JSON.parse(options.body); assert.equal(body.disk, 20); assert.equal(body.cancel_unavail, true); return response(); }
      return url.includes('/users/current') ? json({ id: 42 }) : json({ offers: [offer()] });
    } });
    await assert.rejects(reserveOnce({ config: c, candidate: selectVastOffers([offer()], c)[0], client, env })); assert.equal(puts, 1);
  }
});

test('watch has bounded polls and abort interrupts before network requests', async () => {
  let calls = 0; const timer = clock(); const events = [];
  const result = await runWatcher(raw({ maxPolls: 2 }), { watch: true, env, ...timer,
    emit: e => events.push(e), fetchImpl: async () => { calls++; return json({ offers: [] }); } });
  assert.equal(calls, 2); assert.equal(result.status, 'max-polls'); assert.ok(timer.waits.includes(30000));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(runWatcher(raw(), { env, signal: controller.signal, fetchImpl: async () => { calls++; } }), /abort/i);
  assert.equal(calls, 2);
});

test('CLI defaults to local dry run and rejects conflicting/unknown flags without credentials', () => {
  const run = args => spawnSync(process.execPath, ['scripts/watch-gpu.mjs', ...args], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  const result = run([]); assert.equal(result.status, 0, result.stderr);
  const events = result.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(events[0].mode, 'dry-run'); assert.ok(events.some(e => e.type === 'matches'));
  assert.notEqual(run(['--execute', '--dry-run']).status, 0);
  assert.notEqual(run(['--exeucte']).status, 0);
});

test('real HTTP stalled response body obeys request timeout without exposing token', async t => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' }); response.write('{');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const c = validateConfig(raw({ maxRetries: 0, requestTimeoutMs: 100 }), { env });
  const client = createVastClient({ config: c, token: env.VAST_API_KEY,
    fetchImpl: (url, options) => fetch(`http://127.0.0.1:${server.address().port}${new URL(url).pathname}`, options) });
  const start = Date.now();
  await assert.rejects(client.search(), error => error.code === 'API_READ' && !error.message.includes(env.VAST_API_KEY));
  assert.ok(Date.now() - start < 3000);
});

test('watch deadline stops polling and in-flight abort stops a read without retry', async () => {
  let calls = 0;
  await assert.rejects(runWatcher(raw({ maxWaitMs: 1000 }), { watch: true, env, ...clock(),
    fetchImpl: async () => { calls++; return json({ offers: [] }); } }), /deadline/i);
  assert.equal(calls, 1);
  const controller = new AbortController();
  const client = createVastClient({ config: validateConfig(raw(), { env }), token: 'test', signal: controller.signal,
    fetchImpl: async (_url, { signal }) => {
      calls++;
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        controller.abort();
      });
    } });
  await assert.rejects(client.search(), /abort/i); assert.equal(calls, 2);
});

test('low-level create is guarded by execute and allows only one attempt per client', async () => {
  let puts = 0;
  const fetchImpl = async () => { puts++; return json({ success: true, new_contract: 123 }); };
  const readonly = createVastClient({ config: validateConfig(raw(), { env }), token: 'test', ...clock(), fetchImpl });
  await assert.rejects(readonly.create(101), /execute/i); assert.equal(puts, 0);
  const client = createVastClient({ config: validateConfig(raw(), { execute: true, env }), token: 'test', ...clock(), fetchImpl });
  assert.equal((await client.create(101)).new_contract, 123);
  await assert.rejects(client.create(102), /attempt|once/i); assert.equal(puts, 1);
});

test('snapshot candidates cannot be reserved even under execute', async t => {
  const c = validateConfig(raw({ stateFile: await workspace(t) }), { execute: true, env });
  await assert.rejects(reserveOnce({ config: c, candidate: { id: 101, inventoryKind: 'catalog-snapshot', executable: true }, client: {}, env }), /live/i);
});
