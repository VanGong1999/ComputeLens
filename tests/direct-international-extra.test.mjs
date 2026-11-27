import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { INTERNATIONAL_EXTRA_ADAPTERS as adapters, INTERNATIONAL_EXTRA_BLOCKERS as blockers } from '../src/direct-international-extra.mjs';
const fixture = async id => readFile(new URL(`../fixtures/direct-international-extra/${id}.html`, import.meta.url), 'utf8');
const parse = async id => adapters.find(a => a.id === id).parse(await fixture(id));

test('six official descriptors, canonical providers and explicit native hourly contract', async () => {
  assert.equal(adapters.length, 6);
  const registry = JSON.parse(await readFile(new URL('../data/platforms.json', import.meta.url), 'utf8'));
  const platforms = Array.isArray(registry) ? registry : registry.platforms;
  for (const a of adapters) {
    assert.equal(a.kind, 'official-page');
    assert.match(a.providerUrl, /^https:\/\//);
    assert.ok(platforms.some(p => (p.name ?? p.provider) === a.provider), a.provider);
    assert.deepEqual(a.parse('<html>Login required</html>'), []);
    const offers = await parse(a.id);
    assert.ok(offers.length > 0, a.id);
    const ids = offers.map(o => JSON.stringify([a.id,o.gpu,o.memory,o.gpuCount,o.priceType,o.region,o.location,o.variant,o.cpu,o.ram]));
    assert.equal(new Set(ids).size, offers.length, `${a.id} unique normalized identities`);
    for (const o of offers) {
      assert.equal(o.currency, 'USD'); assert.equal(o.priceBasis, 'per-gpu-hour');
      assert.equal(o.priceNature, 'list'); assert.ok(['ondemand','spot'].includes(o.priceType));
      assert.ok(Number.isFinite(o.hourly) && o.hourly > 0); assert.ok(o.notes.length > 20);
      assert.equal(o.availability, undefined); assert.equal(o.sourcePublishedAt, undefined);
    }
  }
});

test('Modal exact GPU-second rows converted once; unknown VRAM/count remain unknown', async () => {
  const os = await parse('modal-extra');
  assert.deepEqual(os.map(o => Number((o.hourly / 3600).toFixed(6))), [.001972,.001736,.001261,.001097,.000842,.000694,.000583,.000542,.000306,.000222,.000164]);
  assert.deepEqual(os.map(o => o.memory), [null,null,null,null,null,80,40,null,null,null,null]);
  assert.ok(os.some(o => /H100 SXM5/.test(o.gpu)));
  assert.ok(os.every(o => o.gpuCount === undefined && /CPU.*RAM/.test(o.notes)));
  assert.equal(adapters[0].parse((await fixture('modal-extra')).replaceAll('/ sec','/ minute')).length,0);
});

test('Beam excludes committed spend, CPU, RAM and bundled example totals', async () => {
  const os = await parse('beam-extra'); assert.equal(os.length,1);
  assert.equal(os[0].gpu,'RTX 4090 PCIe 24GB'); assert.equal(os[0].hourly,.69);
  assert.equal(os[0].gpuCount,undefined); assert.match(os[0].notes,/additional/);
});

test('JarvisLabs all on-demand and spot prices use confirmed 1 GPU selector', async () => {
  const os = await parse('jarvislabs-extra');
  assert.deepEqual(os.map(o => o.hourly),[4.59,2.29,3.49,1.54,2.19,1.15,1.49,.89,.89,.79,.41,.29,.44,.29]);
  assert.ok(os.every(o => o.gpuCount === 1));
  assert.deepEqual(os.filter(o=>o.priceType==='ondemand').map(o=>o.memory),[141,80,96,80,40,24,24]);
  const a = adapters.find(a=>a.id==='jarvislabs-extra');
  assert.deepEqual(a.parse((await fixture(a.id)).replaceAll('aria-pressed="true"','aria-pressed="false"')),[]);
});

test('Thunder only instance table; confirmed count and explicit SXM preserved', async () => {
  const os = await parse('thundercompute-extra');
  assert.deepEqual(os.map(o=>o.hourly),[.35,.79,1.09,3.2]);
  assert.deepEqual(os.map(o=>o.memory),[48,48,80,80]);
  assert.ok(os.every(o=>o.gpuCount===1)); assert.equal(os.at(-1).gpu,'H100 SXM 80GB');
});

test('Salad all actual table prices across four tiers, no monthly or supply inference', async () => {
  const os = await parse('salad-extra');
  const expected = [[.600,.483,.367,.250],[.440,.347,.253,.160],[.320,.263,.207,.150],[.270,.213,.157,.100],[.270,.217,.163,.110],[.240,.190,.140,.090],[.235,.190,.145,.100],[.220,.180,.140,.100],[.200,.163,.127,.090],[.200,.160,.120,.080],[.200,.160,.120,.080],[.195,.157,.118,.080],[.165,.133,.102,.070],[.155,.127,.098,.070],[.155,.123,.092,.060],[.140,.120,.100,.080],[.115,.098,.082,.065]];
  assert.deepEqual(os.map(o=>o.hourly),expected.flat());
  assert.equal(new Set(os.map(o=>o.variant)).size,4);
  assert.ok(os.some(o=>o.gpu==='RTX 5090 Laptop 24GB'));
  assert.ok(os.every(o=>o.gpuCount===undefined));
});

test('Paperspace excludes commitment, contradictory H100, monthly and multi-GPU cards', async () => {
  const os = await parse('paperspace-extra');
  assert.deepEqual(os.map(o=>o.hourly),[.76,1.89,2.3,1.38,1.1,.82,.78,.56,.51,.45]);
  assert.deepEqual(os.map(o=>o.memory),[null,null,16,null,24,null,16,null,8,8]);
  assert.ok(os.every(o=>o.gpuCount===undefined && !/H100|A100/.test(o.gpu)));
});

test('blockers have dated factual status and never masquerade as direct quotes', () => {
  assert.equal(blockers.length,4);
  for(const b of blockers) { assert.ok(b.provider && b.url && b.status); assert.match(b.reason,/2026-11-2[78]/); }
  assert.equal(blockers.find(b=>b.provider==='DigitalOcean').status,'http-403');
});

test('actual GPU rows stay paired with their exact prices and variants', async () => {
  assert.deepEqual((await parse('modal-extra')).map(o=>o.gpu),['B300','B200','H200 SXM','H100 SXM5','RTX PRO 6000','A100 80GB','A100 40GB','L40S','A10','L4','T4']);
  assert.deepEqual((await parse('jarvislabs-extra')).filter(o=>o.priceType==='ondemand').map(o=>o.gpu),['H200 SXM 141GB','H100 SXM 80GB','RTX PRO 6000 Blackwell 96GB','A100 80GB','A100 40GB','A30 24GB','L4 24GB']);
  assert.deepEqual((await parse('salad-extra')).filter(o=>o.variant==='priority-high').map(o=>o.gpu),['RTX 5090 32GB','RTX 4090 24GB','RTX 5080 16GB','RTX 5070 Ti 16GB','RTX 4080 16GB','RTX 4070 Ti Super 16GB','RTX 5090 Laptop 24GB','RTX 3090 Ti 24GB','RTX 3090 24GB','RTX 5070 12GB','RTX 4070 Ti 12GB','RTX 3080 Ti 12GB','RTX 4070 12GB','RTX 5060 Ti 16GB','RTX 3080 10GB','RTX 4060 Ti 16GB','RTX 5060 8GB']);
  assert.deepEqual((await parse('paperspace-extra')).map(o=>o.gpu),['RTX A4000','RTX A6000','V100 16GB','RTX A5000','P6000 24GB','Quadro RTX 5000','P5000 16GB','Quadro RTX 4000','P4000 8GB','M4000 8GB']);
});

test('missing source unit/count proofs fail closed without fabricated defaults', async () => {
  for(const [id,from,to] of [
    ['thundercompute-extra','gpuCount=1','gpuCount=2'],
    ['salad-extra','USD per GPU-hour','USD per replica-day'],
    ['paperspace-extra','Simply double, quadruple, etc. the specs and price of each type above','Contact sales'],
    ['beam-extra','Per hour','Per day'],
  ]) {
    const a=adapters.find(a=>a.id===id);
    assert.deepEqual(a.parse((await fixture(id)).replaceAll(from,to)),[],id);
  }
});

test('collector retains every priority/SKU identity and native audit prices', async () => {
  const {collectDirect}=await import('../src/direct-pricing.mjs');
  const result=await collectDirect({adapters,fx:{date:'2026-11-27',rates:{USD:7},sourceUrl:'https://example.test/fixture-only'},get:async url=>({status:'online',url,checkedAt:'2026-11-27T16:26:24Z',text:await fixture(adapters.find(a=>a.url===url).id)})});
  assert.equal(result.offers.length,108); assert.equal(new Set(result.offers.map(o=>o.id)).size,108);
  assert.deepEqual(result.health.map(h=>h.parsedOfferCount),[11,1,14,4,68,10]);
  assert.ok(result.health.every(h=>h.status==='online'&&h.rejected.length===0));
  assert.ok(result.offers.every(o=>o.originalCurrency==='USD'&&o.originalHourly>0));
  assert.equal(result.references.length,0);
});

test('fixtures carry real GET provenance and verified checksums', async () => {
  const {createHash}=await import('node:crypto');
  const provenance=JSON.parse(await readFile(new URL('../fixtures/direct-international-extra/provenance.json',import.meta.url),'utf8'));
  for(const p of provenance) {
    const body=await readFile(new URL(`../fixtures/direct-international-extra/${p.fixture}`,import.meta.url));
    assert.equal(createHash('sha256').update(body).digest('hex'),p.fixtureSha256);
    assert.equal(p.status,200); assert.match(p.responseSha256,/^[a-f0-9]{64}$/);
    assert.ok(Number.isFinite(Date.parse(p.fetchedAt)));
    assert.equal(adapters.find(a=>a.url===p.url).parse(body.toString()).length,p.offerCount);
  }
});
