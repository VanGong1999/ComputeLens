import { open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const API = 'https://cloud.vast.ai/api/v0';
const DEFAULTS = Object.freeze({ sources: ['catalog'], catalogPath: 'data/catalog.json', gpuModels: [], providers: [],
  minGpus: 1, maxGpus: 1, minMemoryGb: 0, maxHourlyUsd: 1, diskGb: 20, pollIntervalMs: 30000, maxWaitMs: 3600000,
  maxPolls: 120, maxRetries: 2, requestTimeoutMs: 10000, requestIntervalMs: 10000,
  apiKeyEnv: 'VAST_API_KEY', accountEnv: 'VAST_ACCOUNT_ID', image: '',
  stateFile: '.gpu-watcher-vast-reservation.jsonl', acknowledgeAdditionalCosts: false });
const finite = x => typeof x === 'number' && Number.isFinite(x);
const positiveInt = x => Number.isSafeInteger(x) && x > 0;
const modelKey = x => String(x ?? '').trim().replace(/[_\s]+/g, ' ').toLowerCase();
const fail = (code, message) => Object.assign(new Error(message), { code });
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);

export function validateConfig(raw = {}, { execute = false, env = process.env } = {}) {
  if (!isObject(raw)) throw fail('CONFIG', 'Config must be an object.');
  if (Object.keys(raw).some(key => !Object.hasOwn(DEFAULTS, key))) throw fail('CONFIG', 'Unknown config field; credentials and execute are not allowed in config.');
  if (typeof execute !== 'boolean') throw fail('CONFIG', 'Execute must be a boolean.');
  if (execute) {
    for (const field of ['maxHourlyUsd', 'minGpus', 'maxGpus', 'diskGb', 'apiKeyEnv', 'accountEnv', 'image', 'acknowledgeAdditionalCosts']) {
      if (!Object.hasOwn(raw, field) || raw[field] === '' || raw[field] === false) throw fail('CONFIG', `Execute required field: ${field}.`);
    }
  }
  const c = { ...DEFAULTS, ...raw, execute };
  for (const [key, low, high, integer] of [
    ['minGpus', 1, 32, true], ['maxGpus', 1, 32, true], ['maxHourlyUsd', 0.000001, 10000, false],
    ['minMemoryGb', 0, 10000, false],
    ['diskGb', 1, 10000, false], ['pollIntervalMs', 15000, 3600000, true], ['maxWaitMs', 1000, 86400000, true],
    ['maxPolls', 1, 1000, true], ['maxRetries', 0, 5, true], ['requestTimeoutMs', 100, 60000, true], ['requestIntervalMs', 6000, 3600000, true]
  ]) {
    if (!finite(c[key]) || c[key] < low || c[key] > high || (integer && !Number.isInteger(c[key]))) throw fail('CONFIG', `Invalid config range: ${key}.`);
  }
  if (c.minGpus > c.maxGpus) throw fail('CONFIG', 'minGpus must not exceed maxGpus.');
  for (const key of ['sources', 'gpuModels', 'providers']) {
    if (!Array.isArray(c[key]) || c[key].length > 100 || c[key].some(x => typeof x !== 'string' || !x.trim() || x.length > 120)) throw fail('CONFIG', `Invalid config list: ${key}.`);
    c[key] = [...new Set(c[key])];
  }
  if (!c.sources.length || c.sources.some(x => !['vast', 'catalog'].includes(x))) throw fail('CONFIG', 'Sources must contain vast and/or catalog.');
  for (const key of ['apiKeyEnv', 'accountEnv']) if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(c[key])) throw fail('CONFIG', `Invalid environment variable name: ${key}.`);
  for (const key of ['catalogPath', 'stateFile']) if (typeof c[key] !== 'string' || !c[key].trim() || c[key].includes('\0')) throw fail('CONFIG', `Invalid config path: ${key}.`);
  if (typeof c.image !== 'string' || c.image.length > 256 || /\s/.test(c.image)) throw fail('CONFIG', 'Invalid image reference.');
  if (typeof c.acknowledgeAdditionalCosts !== 'boolean') throw fail('CONFIG', 'acknowledgeAdditionalCosts must be boolean.');
  if (c.sources.includes('vast')) {
    const token = env[c.apiKeyEnv];
    if (typeof token !== 'string' || !token.trim() || /\s/.test(token)) throw fail('CONFIG', 'API key environment variable is missing or invalid.');
  }
  if (execute) {
    if (!c.sources.includes('vast')) throw fail('CONFIG', 'Execute requires the vast live API source.');
    if (!c.image || !c.acknowledgeAdditionalCosts) throw fail('CONFIG', 'Execute image and additional-cost acknowledgement are required.');
    if (!/^[1-9]\d*$/.test(env[c.accountEnv] ?? '') || !Number.isSafeInteger(Number(env[c.accountEnv]))) throw fail('CONFIG', 'Account environment variable must contain a positive numeric account ID.');
  }
  return Object.freeze(c);
}

function modelMatches(name, c) { return !c.gpuModels.length || c.gpuModels.some(x => modelKey(x) === modelKey(name)); }
function providerMatches(name, c) { return !c.providers.length || c.providers.some(x => modelKey(x) === modelKey(name)); }

export function selectVastOffers(rows, c) {
  if (!Array.isArray(rows)) throw fail('API_SCHEMA', 'Expected an offers array.');
  if (!providerMatches('Vast.ai', c)) return [];
  return rows.filter(isObject).flatMap(o => {
    if (!positiveInt(o.id) || !positiveInt(o.num_gpus) || o.num_gpus < c.minGpus || o.num_gpus > c.maxGpus || !modelMatches(o.gpu_name, c)) return [];
    // Official docs label gpu_ram MB; use a conservative 1024 threshold, without
    // rounding up or inferring per-GPU capacity from gpu_total_ram/model names.
    if (c.minMemoryGb > 0 && (!finite(o.gpu_ram) || o.gpu_ram < c.minMemoryGb * 1024)) return [];
    if (o.rentable !== true || o.rented !== false || o.verification !== 'verified' || o.is_bid !== false) return [];
    if (![o.dph_total, o.storage_cost, o.disk_space].every(finite) || o.dph_total < 0 || o.storage_cost < 0 || o.disk_space < c.diskGb) return [];
    // Conservatively add requested storage even if dph_total already includes it.
    // Use a 28-day month so the conversion does not underestimate shorter months.
    const hourlyUsd = o.dph_total + o.storage_cost * c.diskGb / (24 * 28);
    if (!finite(hourlyUsd) || hourlyUsd > c.maxHourlyUsd) return [];
    return [{ id: o.id, provider: 'Vast.ai', gpu: o.gpu_name, gpuCount: o.num_gpus,
      hourlyUsd, quotedHourlyUsd: o.dph_total, storageMonthlyUsdPerGb: o.storage_cost,
      currency: 'USD', priceBasis: 'per-instance-hour', inventoryKind: 'official-api-live',
      executable: true, officialUrl: 'https://cloud.vast.ai/create/' }];
  }).sort((a, b) => a.hourlyUsd - b.hourlyUsd || a.id - b.id);
}

function safeUrl(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.origin + u.pathname : null; } catch { return null; }
}

export function catalogMatches(data, c) {
  if (!isObject(data) || !Array.isArray(data.offers)) throw fail('CATALOG_SCHEMA', 'Catalog must contain an offers array.');
  return data.offers.filter(isObject).filter(o => modelMatches(o.gpu, c) && providerMatches(o.provider, c)).flatMap(o => {
    const gpuCount = positiveInt(o.gpuCount) ? o.gpuCount : null;
    if (c.minMemoryGb > 0 && (!finite(o.memory) || o.memory < c.minMemoryGb)) return [];
    if (gpuCount !== null && (gpuCount < c.minGpus || gpuCount > c.maxGpus)) return [];
    return [{ id: o.id ?? null, provider: o.provider ?? null, gpu: o.gpu ?? null, gpuCount,
      hourly: finite(o.hourly) && o.hourly >= 0 ? o.hourly : null, currency: o.currency ?? null,
      priceBasis: o.priceBasis ?? null, updatedAt: o.updatedAt ?? data.meta?.updatedAt ?? null,
      inventoryKind: 'catalog-snapshot', executable: false, officialUrl: safeUrl(o.providerUrl),
      reason: gpuCount === null ? 'Snapshot only; GPU count unknown; verify on official site.' : 'Snapshot only; not live inventory or a budget-approved quote.' }];
  });
}

export async function abortableSleep(ms, signal) { await delay(ms, undefined, { signal }); }
function checkDeadline(signal, now, deadline) {
  signal?.throwIfAborted();
  if (now() >= deadline) throw fail('DEADLINE', 'Watcher deadline reached.');
}

export function createVastClient({ config: c, token, fetchImpl = globalThis.fetch, sleep = abortableSleep,
  now = Date.now, signal, deadline = Infinity }) {
  let nextRequestAt = 0;
  let createAttempted = false;
  async function wait(ms) {
    checkDeadline(signal, now, deadline);
    if (now() + ms >= deadline) throw fail('DEADLINE', 'Retry/pacing would exceed watcher deadline.');
    if (ms > 0) await sleep(ms, signal);
    checkDeadline(signal, now, deadline);
  }
  async function request(path, method = 'GET', body) {
    const maxRetries = method === 'GET' ? c.maxRetries : 0;
    for (let attempt = 0; ; attempt++) {
      await wait(Math.max(0, nextRequestAt - now()));
      nextRequestAt = now() + c.requestIntervalMs;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Math.min(c.requestTimeoutMs, Math.max(1, deadline - now())));
      const requestSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      let response; let result; let caught;
      try {
        response = await fetchImpl(`${API}${path}`, { method, redirect: 'error', signal: requestSignal,
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
        if (response.ok) result = await response.json();
        else await response.body?.cancel();
      } catch { caught = true; } finally { clearTimeout(timeout); }
      if (!caught && response?.ok) return result;
      // Never attach provider bodies, request headers, or native error causes to errors.
      if (method !== 'GET') {
        if (!caught && response && [400, 401, 403, 404, 410, 429].includes(response.status)) throw fail('CREATE_REJECTED', `Create rejected (HTTP ${response.status}); no automatic retry; review account and journal.`);
        throw fail('CREATE_UNCERTAIN', 'Create outcome uncertain; no retry. Review official instances and journal manually.');
      }
      checkDeadline(signal, now, deadline);
      const retryable = caught || response?.status === 429 || response?.status >= 500;
      if (!retryable || attempt >= maxRetries) throw fail('API_READ', caught ? 'API read failed or timed out (bounded retries exhausted).' : `API read failed (HTTP ${response.status}).`);
      let retryAfterMs = 0;
      const retryHeader = response?.headers.get('retry-after');
      if (retryHeader) {
        retryAfterMs = /^\d+(\.\d+)?$/.test(retryHeader) ? Number(retryHeader) * 1000 : Date.parse(retryHeader) - now();
        if (!finite(retryAfterMs)) retryAfterMs = 0;
      }
      await wait(Math.max(c.requestIntervalMs * 2 ** attempt, retryAfterMs));
    }
  }
  return {
    async search(id) {
      const q = { type: 'ondemand', limit: 100, verified: { eq: true }, rentable: { eq: true }, rented: { eq: false },
        num_gpus: { gte: c.minGpus, lte: c.maxGpus }, dph_total: { lte: c.maxHourlyUsd }, disk_space: { gte: c.diskGb },
        allocated_storage: c.diskGb, order: [['dph_total', 'asc']] };
      if (c.gpuModels.length) q.gpu_name = { in: c.gpuModels.map(x => x.trim().replace(/\s+/g, '_')) };
      if (c.minMemoryGb > 0) q.gpu_ram = { gte: c.minMemoryGb * 1024 };
      if (id !== undefined) q.id = { eq: id };
      const data = await request(`/bundles/?q=${encodeURIComponent(JSON.stringify(q))}`);
      if (!isObject(data) || !Array.isArray(data.offers)) throw fail('API_SCHEMA', 'API returned an invalid offers array.');
      return data.offers;
    },
    account: () => request('/users/current/'),
    async create(id) {
      if (c.execute !== true) throw fail('EXECUTE_DISABLED', 'Create requires explicit execute.');
      if (!positiveInt(id)) throw fail('CONFIG', 'Invalid offer ID.');
      if (createAttempted) throw fail('CREATE_ALREADY_ATTEMPTED', 'Only one create attempt is allowed per client.');
      createAttempted = true;
      return request(`/asks/${id}/`, 'PUT', { client_id: 'me', image: c.image, disk: c.diskGb,
        runtype: 'ssh', target_state: 'running', cancel_unavail: true, label: 'gpu-watcher' });
    }
  };
}

export async function reserveOnce({ config: c, candidate, client, env = process.env, signal, now = Date.now, deadline = Infinity }) {
  if (c.execute !== true) return { status: 'dry-run' };
  if (candidate?.inventoryKind !== 'official-api-live' || candidate.executable !== true || !positiveInt(candidate.id)) throw fail('NOT_LIVE', 'Only an official live API offer can be reserved.');
  checkDeadline(signal, now, deadline);
  const stateFile = resolve(c.stateFile);
  try { await readFile(stateFile); throw fail('JOURNAL_EXISTS', 'Reservation journal already exists; review official instances before another execution.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const account = await client.account();
  if (!positiveInt(account?.id) || String(account.id) !== env[c.accountEnv]) throw fail('ACCOUNT_MISMATCH', 'Authenticated account does not match the account environment variable.');
  const fresh = selectVastOffers(await client.search(candidate.id), c).find(o => o.id === candidate.id);
  if (!fresh) throw fail('OFFER_CHANGED', 'Offer is no longer available within GPU/disk/budget limits.');
  checkDeadline(signal, now, deadline);
  let handle;
  try { handle = await open(stateFile, 'wx', 0o600); }
  catch (error) { if (error.code === 'EEXIST') throw fail('JOURNAL_EXISTS', 'Reservation journal exists; concurrent create blocked; review manually.'); throw fail('JOURNAL_IO', 'Cannot create reservation journal.'); }
  // Exclusive file creation is the cross-process lock. Keep it after every outcome,
  // including crashes. fsync the intent BEFORE the only mutation request.
  const record = async entry => { await handle.writeFile(`${JSON.stringify(entry)}\n`); await handle.sync(); };
  try {
    await record({ status: 'attempted', offerId: fresh.id, gpuCount: fresh.gpuCount, hourlyUsd: fresh.hourlyUsd, at: new Date(now()).toISOString() });
    checkDeadline(signal, now, deadline);
    let result;
    try {
      result = await client.create(fresh.id);
      if (result?.success === false) throw fail('CREATE_REJECTED', 'Create rejected; review official account before retrying manually.');
      if (result?.success !== true || !positiveInt(result.new_contract)) throw fail('CREATE_UNCERTAIN', 'Create outcome uncertain (missing contract ID); review official instances manually.');
    } catch (error) {
      const rejected = error.code === 'CREATE_REJECTED';
      try { await record({ status: rejected ? 'rejected' : 'uncertain', offerId: fresh.id }); }
      catch { throw fail('CREATE_UNCERTAIN', 'Create outcome/journal uncertain; no retry. Review official instances manually.'); }
      throw fail(rejected ? 'CREATE_REJECTED' : 'CREATE_UNCERTAIN', rejected ? 'Create rejected; no retry. Review account and journal manually.' : 'Create outcome uncertain; no retry. Review official instances and journal manually.');
    }
    try { await record({ status: 'created', offerId: fresh.id, instanceId: result.new_contract }); }
    catch { throw fail('CREATE_UNCERTAIN', 'Create succeeded but journal update failed; no retry. Review official instances manually.'); }
    return { status: 'created', offerId: fresh.id, instanceId: result.new_contract, officialUrl: 'https://cloud.vast.ai/instances/' };
  } finally { await handle.close(); }
}

export async function runWatcher(raw = {}, { execute = false, watch = false, env = process.env, emit = () => {},
  fetchImpl = globalThis.fetch, sleep = abortableSleep, now = Date.now, signal } = {}) {
  const c = validateConfig(raw, { execute, env });
  const deadline = now() + c.maxWaitMs;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(fail('DEADLINE', 'Watcher deadline reached.')), c.maxWaitMs);
  const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const client = c.sources.includes('vast') ? createVastClient({ config: c, token: env[c.apiKeyEnv], fetchImpl, sleep, now, signal: combined, deadline }) : null;
  try {
    checkDeadline(combined, now, deadline);
    emit({ type: 'start', mode: execute ? 'execute' : watch ? 'watch' : 'dry-run', sources: c.sources,
      maxHourlyUsd: c.maxHourlyUsd, maxGpus: c.maxGpus, maxWaitMs: c.maxWaitMs });
    for (let poll = 1; poll <= c.maxPolls; poll++) {
      checkDeadline(combined, now, deadline);
      if (c.sources.includes('catalog')) {
        let data;
        try { data = JSON.parse(await readFile(c.catalogPath, { encoding: 'utf8', signal: combined })); }
        catch { checkDeadline(combined, now, deadline); throw fail('CATALOG_READ', 'Cannot read catalog JSON.'); }
        emit({ type: 'matches', source: 'catalog', poll, matches: catalogMatches(data, c) });
      }
      if (client) {
        const matches = selectVastOffers(await client.search(), c);
        emit({ type: 'matches', source: 'vast', poll, matches });
        if (execute && matches.length) {
          const result = await reserveOnce({ config: c, candidate: matches[0], client, env, signal: combined, now, deadline });
          emit({ type: 'reservation', ...result }); return result;
        }
      }
      if (!watch) return { status: 'once' };
      if (poll < c.maxPolls) {
        const remaining = deadline - now();
        if (remaining <= c.pollIntervalMs) { await sleep(Math.max(0, remaining), combined); throw fail('DEADLINE', 'Watcher deadline reached.'); }
        await sleep(c.pollIntervalMs, combined);
      }
    }
    return { status: 'max-polls' };
  } finally { clearTimeout(timeout); }
}
