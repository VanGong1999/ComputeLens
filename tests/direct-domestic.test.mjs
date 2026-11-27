import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DOMESTIC_ADAPTERS, DOMESTIC_BLOCKERS } from '../src/direct-domestic.mjs';

const fixture = name => readFile(new URL(`../fixtures/direct-domestic/${name}`, import.meta.url), 'utf8');
const adapter = provider => {
  const found = DOMESTIC_ADAPTERS.find(a => a.provider === provider);
  assert.ok(found, `Missing official adapter: ${provider}`);
  return found;
};
const prices = offers => offers.map(o => [o.gpu, o.memory, o.hourly, o.priceType]);

test('descriptors join the canonical registry and retain official source provenance', async () => {
  const registry = JSON.parse(await readFile(new URL('../data/platforms.json', import.meta.url)));
  assert.equal(DOMESTIC_ADAPTERS.length, 7);
  assert.equal(new Set(DOMESTIC_ADAPTERS.map(a => a.id)).size, 7);
  for (const a of DOMESTIC_ADAPTERS) {
    assert.equal(a.providerUrl, registry.find(p => p.name === a.provider)?.url);
    assert.match(a.url, /^https:\/\//);
    assert.ok(['official-api', 'official-page'].includes(a.kind));
    assert.equal(typeof a.parse, 'function');
  }
  assert.ok(DOMESTIC_BLOCKERS.some(b => b.provider === 'AutoDL' && /AuthorizeFailed/.test(b.reason)));
  assert.ok(DOMESTIC_BLOCKERS.some(b => b.provider === '恒源云' && /401/.test(b.reason)));
  for (const b of DOMESTIC_BLOCKERS) {
    assert.ok(registry.some(p => p.name === b.provider));
    assert.ok(b.url && b.status && b.reason);
  }
});

test('CompShare uses the ondemand/spot columns and divides only explicit GPU quantities', async () => {
  const offers = adapter('优云智算').parse(await fixture('compshare.html'));
  assert.deepEqual(prices(offers.slice(0, 6)), [
    ['RTX 4090 24GB', 24, 1.92, 'ondemand'], ['RTX 4090 24GB', 24, 1.31, 'spot'],
    ['RTX 4090 24GB', 24, 2.03, 'ondemand'], ['RTX 4090 24GB', 24, 1.34, 'spot'],
    ['RTX 4090 24GB', 24, 2.03, 'ondemand'], ['RTX 4090 24GB', 24, 1.345, 'spot'],
  ]);
  const eight = offers.find(o => /20.10.*8/.test(o.notes));
  assert.equal(eight.hourly, 2.5125);
  assert.equal(eight.gpuCount, 8);
  assert.equal(eight.cpu, 124);
  assert.equal(eight.ram, 940);
  assert.ok(offers.some(o => o.gpu === 'RTX 4090 48GB' && o.hourly === 3.8));
  assert.ok(!offers.some(o => o.gpu === 'RTX 4090 48GB' && o.priceType === 'spot'));
  assert.equal(offers[0].cpu, 14);
  assert.equal(offers[0].ram, 32);
});

test('CompShare rejects corrupt counts and header changes instead of guessing a column', async () => {
  const a = adapter('优云智算'), html = await fixture('compshare.html');
  assert.throws(() => a.parse(html.replace('1*GPU', '?*GPU')), /GPU|数量|count/i);
  assert.throws(() => a.parse(html.replaceAll('按量计费', '按月计费')), /header|表头|按量/i);
});

test('DAMODEL reads native per-card API prices, preserves PCIe/SXM and excludes CPU-only', async () => {
  const offers = adapter('丹摩 DAMODEL').parse(await fixture('damodel.json'));
  assert.equal(offers.length, 17);
  assert.deepEqual(prices(offers.slice(0, 3)), [
    ['RTX 4090 24GB', 24, 1.78, 'ondemand'], ['P40 24GB', 24, 0.5, 'ondemand'],
    ['L40S 48GB', 48, 4.5, 'ondemand'],
  ]);
  assert.ok(offers.some(o => o.gpu === 'H800 PCIe 80GB' && o.hourly === 12));
  assert.ok(offers.some(o => o.gpu === 'A800 SXM4 80GB' && /0.7097/.test(o.notes)));
  assert.ok(offers.some(o => o.priceType === 'spot' && o.hourly === 1.2));
  assert.equal(offers[0].gpuCount, 1);
  assert.equal(offers[0].availability, undefined, 'max_gpu_count is not a proven stock count');
  assert.throws(() => adapter('丹摩 DAMODEL').parse('{"status":"401"}'), /result|schema/i);
});

test('Featurize uses unitPrice, not host GPU count or long-term package prices', async () => {
  const offers = adapter('Featurize').parse(await fixture('featurize.html'));
  assert.ok(offers.length > 10);
  assert.deepEqual(prices(offers.slice(0, 1)), [['RTX 5090 32GB', 32, 3, 'ondemand']]);
  assert.ok(offers.some(o => o.gpu === 'RTX 4090 48GB' && o.hourly === 3));
  assert.ok(offers.some(o => o.gpu === 'RTX PRO 6000 96GB' && o.hourly === 6.19));
  assert.ok(offers.some(o => o.memory === null && o.gpu === 'RTX 4090' && /25165824000/.test(o.notes)));
  assert.ok(!offers.some(o => /CPU/i.test(o.gpu)));
  assert.ok(offers.every(o => o.gpuCount === 1));
  assert.ok(offers.every(o => !('availability' in o)), 'do not turn per-host capacity into platform-wide slots');
  assert.throws(() => adapter('Featurize').parse('<script id="__NEXT_DATA__">{broken}</script>'));
});

test('Suanli separates service, batch, spot, and explicit eight-GPU hourly packages', async () => {
  const offers = adapter('共绩算力').parse(await fixture('suanli.html'));
  assert.equal(offers.length, 60);
  assert.deepEqual(prices(offers.slice(0, 3)), [
    ['RTX 4090 24GB', 24, 1.98, 'ondemand'], ['RTX 4090 48GB', 48, 3.02, 'ondemand'],
    ['RTX 5090 32GB', 32, 3.78, 'ondemand'],
  ]);
  assert.ok(offers.some(o => o.gpu === 'PRO6000D 84GB' && o.hourly === 11));
  assert.ok(offers.some(o => o.gpu === 'H800 80GB' && o.priceType === 'spot' && o.hourly === 15));
  assert.ok(offers.some(o => /15.84.*8/.test(o.notes) && o.hourly === 1.98));
  assert.ok(!offers.some(o => o.hourly === 368.76));
});

test('JYGpu keeps current displayed hourly price, not strike-through or monthly discounts', async () => {
  const offers = adapter('极智算').parse(await fixture('jygpu.html'));
  assert.deepEqual(prices(offers), [
    ['RTX 4090 24GB', 24, 1.57, 'ondemand'], ['昇腾 910B 64GB', 64, 2.97, 'ondemand'],
    ['燧原 S60 48GB', 48, 0.99, 'ondemand'],
  ]);
  assert.ok(offers.every(o => !('gpuCount' in o)));
  assert.equal(offers[0].cpu, 15);
  assert.equal(offers[0].disk, 100);
});

test('Galaxy preserves all seven advertised variants and records unknown promotion conditions', async () => {
  const offers = adapter('智星云').parse(await fixture('galaxy.html'));
  assert.deepEqual(prices(offers), [
    ['A100 SXM4 80GB', 80, 8, 'ondemand'], ['A100 SXM4 40GB', 40, 2.75, 'ondemand'],
    ['A800 SXM4 40GB', 40, 2.31, 'ondemand'], ['RTX 5090 32GB', 32, 3.16, 'ondemand'],
    ['RTX 4090 48GB', 48, 2.53, 'ondemand'], ['RTX 4090 24GB', 24, 1.65, 'ondemand'],
    ['A40 48GB', 48, 2.2, 'ondemand'],
  ]);
  assert.ok(offers.every(o => !('gpuCount' in o) && /未.*核实|未公布/.test(o.notes)));
});

test('Suanjia rejects the 3060 card with no explicit hour unit and distinguishes 4090D/48GB', async () => {
  const offers = adapter('算家云').parse(await fixture('suanjia.html'));
  assert.deepEqual(prices(offers), [
    ['A100 SXM4 80GB', 80, 9.8, 'ondemand'], ['RTX 4090 24GB', 24, 1.24, 'ondemand'],
    ['RTX 4090D 24GB', 24, 1.14, 'ondemand'], ['RTX 5090 32GB', 32, 2.68, 'ondemand'],
    ['RTX 3090 24GB', 24, 1.2, 'ondemand'], ['L40S 48GB', 48, 5.08, 'ondemand'],
    ['RTX 4090 48GB', 48, 2.28, 'ondemand'],
  ]);
  assert.ok(offers.every(o => !('gpuCount' in o)));
});

test('empty/login pages cannot fabricate offers; every real offer has native numeric units', async () => {
  const files = ['compshare.html', 'damodel.json', 'featurize.html', 'suanli.html', 'jygpu.html', 'galaxy.html', 'suanjia.html'];
  const providers = ['优云智算', '丹摩 DAMODEL', 'Featurize', '共绩算力', '极智算', '智星云', '算家云'];
  for (let i = 0; i < files.length; i++) {
    const a = adapter(providers[i]);
    let noOffers;
    try { noOffers = a.parse('<html>登录后查看价格</html>'); } catch { noOffers = []; }
    assert.deepEqual(noOffers, []);
    for (const o of a.parse(await fixture(files[i]))) {
      assert.ok(o.gpu && (o.memory === null || (typeof o.memory === 'number' && o.memory > 0)));
      assert.ok(o.variant);
      assert.equal(o.priceNature, 'list');
      assert.ok(typeof o.hourly === 'number' && Number.isFinite(o.hourly) && o.hourly > 0);
      assert.equal(o.currency, 'CNY');
      assert.equal(o.priceBasis, 'per-gpu-hour');
      assert.ok(['ondemand', 'spot'].includes(o.priceType));
      assert.ok(typeof o.notes === 'string' && o.notes.length > 0);
    }
  }
});

test('host/SKU/service variants stay distinct and do not change when source rows are reordered', async () => {
  for (const [provider, file] of [['优云智算', 'compshare.html'], ['丹摩 DAMODEL', 'damodel.json'], ['Featurize', 'featurize.html'], ['共绩算力', 'suanli.html']]) {
    const offers = adapter(provider).parse(await fixture(file));
    const keys = offers.map(o => JSON.stringify([o.variant, o.gpu, o.memory, o.gpuCount, o.cpu, o.ram, o.priceType]));
    assert.equal(new Set(keys).size, keys.length, `${provider}: price/notes must not be needed to distinguish offers`);
  }
  const html = await fixture('compshare.html');
  const reordered = html.replace(/<tbody>([\s\S]*?)<\/tbody>/g, (_, body) => `<tbody>${[...body.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/g)].map(m => m[0]).reverse().join('')}</tbody>`);
  const signature = s => adapter('优云智算').parse(s).map(o => JSON.stringify(o)).sort();
  assert.deepEqual(signature(reordered), signature(html));
});
