import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { INTERNATIONAL_ADAPTERS, INTERNATIONAL_BLOCKERS } from '../src/direct-international.mjs';

const fixture = async id => readFile(new URL(`../fixtures/direct-international-${id}.html`, import.meta.url), 'utf8');
const adapter = id => INTERNATIONAL_ADAPTERS.find(a => a.id === id);
const parse = async id => adapter(id).parse(await fixture(id));
const tuples = rows => rows.map(o => [o.gpu, o.memory, o.hourly]);

test('all descriptors use registry names/homepages and emit native bounded prices without invented inventory', async () => {
  const platforms = JSON.parse(await readFile(new URL('../data/platforms.json', import.meta.url)));
  assert.equal(INTERNATIONAL_ADAPTERS.length, 7);
  for (const a of INTERNATIONAL_ADAPTERS) {
    assert.equal(a.providerUrl, platforms.find(p => p.name === a.provider)?.url);
    assert.equal(a.kind, 'official-page'); assert.ok(a.url.startsWith('https://'));
    const rows = await parse(a.id); assert.ok(rows.length > 0, a.id);
    for (const o of rows) {
      assert.ok(Number.isFinite(o.hourly) && o.hourly > 0);
      assert.equal(o.currency, 'USD'); assert.equal(o.priceBasis, 'per-gpu-hour');
      assert.ok(['ondemand', 'spot'].includes(o.priceType));
      assert.equal(o.priceNature, a.id === 'tensordock' ? 'typical' : 'list');
      assert.ok(o.memory === null || o.memory > 0);
      assert.ok(!Object.hasOwn(o, 'stock'));
      assert.notEqual(o.availability, 'available');
      if (o.gpuCount !== undefined) assert.ok(Number.isInteger(o.gpuCount) && o.gpuCount > 0);
    }
    assert.deepEqual(a.parse('<html><h1>Sign in / temporarily unavailable</h1></html>'), []);
  }
  assert.deepEqual(INTERNATIONAL_BLOCKERS.map(b => b.provider), ['Scaleway']);
  assert.match(INTERNATIONAL_BLOCKERS[0].reason, /403/);
});

test('RunPod preserves both cloud tiers and PCIe/SXM/NVL, excluding MIG and Serverless', async () => {
  const expected = [
    ['B300 288GB',288,10.49,6.94],['H200 141GB',141,5.29,3.59],['B200 180GB',180,8.99,5.98],
    ['RTX PRO 6000 96GB',96,2.69,1.69],['H100 NVL 94GB',94,3.19,2.59],['H100 PCIe 80GB',80,2.89,1.99],
    ['H100 SXM 80GB',80,4.39,2.69],['A100 PCIe 80GB',80,2.09,1.19],['A100 SXM 80GB',80,2.19,1.39],
    ['L40S 48GB',48,1.09,.79],['RTX 6000 Ada 48GB',48,1.09,.74],['A40 48GB',48,.59,.35],
    ['L40 48GB',48,.82,.69],['RTX A6000 48GB',48,.69,.33],['RTX 5090 32GB',32,1.39,.69],
    ['L4 24GB',24,.69,.44],['RTX 3090 24GB',24,.5,.22],['RTX 4090 24GB',24,.89,.34],['RTX A5000 24GB',24,.27,.16]
  ];
  const rows = await parse('runpod');
  assert.deepEqual(tuples(rows), expected.flatMap(([g,m,s,c]) => [[g,m,s],[g,m,c]]));
  assert.ok(rows.every(o => o.gpuCount === undefined));
  assert.match(rows[0].notes, /Secure Cloud/); assert.match(rows[1].notes, /Community Cloud/);
  assert.equal(rows[0].variant, 'secure'); assert.equal(rows[1].variant, 'community');
  assert.equal(new Set(rows.map(o => JSON.stringify([o.gpu,o.memory,o.gpuCount,o.priceType,o.region,o.location,o.variant,o.cpu,o.ram]))).size,38);
});

test('Lambda retains all four explicit instance sizes without dividing per-GPU prices twice', async () => {
  const rows = await parse('lambda');
  assert.deepEqual(rows.map(o => [o.gpu,o.gpuCount,o.hourly]), [
    ['HGX B200 180GB',8,7.69],['HGX H100 80GB',8,4.59],['HGX A100 80GB',8,3.19],['HGX A100 40GB',8,1.99],['V100 16GB',8,.79],
    ['B200 SXM6 180GB',4,7.79],['H100 SXM 80GB',4,4.69],['A100 PCIe 40GB',4,1.99],['RTX A6000 48GB',4,1.09],
    ['B200 SXM6 180GB',2,7.89],['H100 SXM 80GB',2,4.79],['A100 PCIe 40GB',2,1.99],['RTX A6000 48GB',2,1.09],
    ['B200 SXM6 180GB',1,7.99],['GH200 96GB',1,2.59],['H100 SXM 80GB',1,4.89],['H100 PCIe 80GB',1,3.79],
    ['A100 SXM 40GB',1,1.99],['A100 PCIe 40GB',1,1.99],['A10 24GB',1,1.29],['RTX A6000 48GB',1,1.09],['Quadro RTX 6000 24GB',1,.69]
  ]);
  assert.match(rows[0].notes, /8 GPU/); assert.match(rows[0].notes, /PRICE\/GPU\/HR/);
});

test('Hyperstack reads on-demand only, keeps 192GB B200 and SE/NVLink variants, and labels maxima', async () => {
  const rows = await parse('hyperstack');
  assert.deepEqual(tuples(rows), [
    ['H200 SXM 141GB',141,3.99],['H100 SXM 80GB',80,3.2],['H100 NVLink 80GB',80,2.6],['H100 80GB',80,2.5],
    ['RTX PRO 6000 SE 96GB',96,1.85],['A100 SXM 80GB',80,1.6],['A100 NVLink 80GB',80,1.4],['A100 80GB',80,1.35],
    ['L40 48GB',48,1],['RTX A6000 48GB',48,.5],['RTX A4000 16GB',16,.15],['B200 192GB',192,6],['B300 288GB',288,7.4]
  ]);
  assert.ok(rows.every(o => o.cpu === undefined && o.ram === undefined && o.gpuCount === undefined));
  assert.match(rows[0].notes, /Max pCPUs/);
});

test('Verda exact live rows include confidentiality and spot variants, excluding CPU/serverless/cluster prices', async () => {
  const expected = [
    ['GB300 SXM6 288GB',288,14.41,7.205],['B300 SXM6 268GB',268,12.53,6.265],['B200 SXM6 180GB',180,9.603,4.802],
    ['H200 SXM5 141GB',141,6.768,3.384],['H100 SXM5 80GB',80,5.293,2.647],['H100 SXM5 80GB',80,5.293,2.647],
    ['A100 SXM4 80GB',80,2.410,1.205],['A100 SXM4 40GB',40,1.733,.8665],['V100 16GB',16,.256,.128],
    ['RTX PRO 6000 96GB',96,2.864,1.432],['L40S 48GB',48,2.079,1.040],['RTX 6000 Ada 48GB',48,1.622,.811],
    ['RTX A6000 48GB',48,.897,.4485],['B300 CC SXM6 268GB',268,12.78,6.39],['B200 CC SXM6 180GB',180,9.795,4.898],
    ['RTX PRO 6000 CC 96GB',96,2.921,1.461]
  ];
  const rows = await parse('verda');
  assert.deepEqual(tuples(rows), expected.flatMap(([g,m,d,s]) => [[g,m,d],[g,m,s]]));
  assert.ok(rows.every(o => o.gpuCount === 1));
  assert.equal(rows[0].priceType, 'ondemand'); assert.equal(rows[1].priceType, 'spot');
  assert.equal(rows[8].ram, 120); assert.equal(rows[10].ram, 170);
});

test('Nebius never confuses system RAM with VRAM or turns dynamic from-prices into firm quotes', async () => {
  const rows = await parse('nebius');
  assert.deepEqual(tuples(rows), [['HGX B300',null,9.5],['HGX B200',null,8.5],['HGX H200',null,5.4],['HGX H100',null,4.5],['RTX PRO 6000',null,1.8]]);
  assert.ok(rows.every(o => o.gpuCount === undefined && o.priceType === 'ondemand'));
  assert.match(rows[0].notes, /VRAM.*not specified/i);
});

test('OVH only divides the hourly instance column by explicit counts; no monthly/AI-node/coming-soon quotes', async () => {
  const rows = await parse('ovh');
  const expected = [
    ['b300-1920',8,12.4125],['l40s-90',1,1.8],['l40s-180',2,1.8],['l40s-360',4,1.8],
    ['a10-45',1,1],['a10-90',2,1],['a10-180',4,1],['a100-180',1,3.07],['a100-360',2,3.075],['a100-720',4,3.0725],
    ['h100-380',1,2.99],['h100-760',2,2.99],['h100-1520',4,2.9925],['h200-1920',8,6.195],['h200-1920-eph',8,6.195],
    ['l4-90',1,1],['l4-180',2,1],['l4-360',4,1],['rtx5000-28',1,.6],['rtx5000-56',2,.6],['rtx5000-84',3,.6],
    ['t1-45',1,.77],['t1-le-45',1,.77],['t1-90',2,.775],['t1-le-90',2,.775],['t1-180',4,.775],['t1-le-180',4,.775],
    ['t2-45',1,.88],['t2-le-45',1,.88],['t2-90',2,.88],['t2-le-90',2,.88],['t2-180',4,.8825],['t2-le-180',4,.8825]
  ];
  assert.equal(rows.length, expected.length);
  expected.forEach(([sku,count,price],i) => { assert.ok(rows[i].notes.includes(`SKU ${sku};`)); assert.equal(rows[i].gpuCount,count); assert.ok(Math.abs(rows[i].hourly-price)<1e-10); });
  assert.equal(rows[0].availability,'unavailable'); assert.match(rows[0].notes,/99.3 USD\/instance-hour/);
  assert.equal(rows[27].gpu,'V100S 32GB');
  assert.deepEqual(rows.map(o => o.variant), expected.map(row => row[0]));
  assert.equal(new Set(rows.map(o => JSON.stringify([o.gpu,o.memory,o.gpuCount,o.priceType,o.region,o.location,o.variant,o.cpu,o.ram]))).size,33);
});

test('TensorDock extracts its own GPU table, not competitors or resource add-ons, retaining published age', async () => {
  const rows = await parse('tensordock');
  assert.deepEqual(tuples(rows), [['H100 SXM5 80GB',80,2.25],['A100 SXM4 80GB',80,1.8],['A100 PCIe 80GB',80,1.5],
    ['V100 SXM2 16GB',16,.17],['L40 48GB',48,.95],['RTX 4090 24GB',24,.35],['RTX 3090 24GB',24,.2],
    ['RTX 6000 Ada 48GB',48,.75],['RTX A6000 48GB',48,.45],['RTX A4000 16GB',16,.1]]);
  assert.ok(rows.every(o => /July 24, 2024/.test(o.notes) && /varies by host/.test(o.notes) && o.gpuCount === undefined));
  assert.ok(rows.every(o => o.sourcePublishedAt === '2024-07-24' && o.priceNature === 'typical'));
  const noDate = (await fixture('tensordock')).replaceAll('July 24, 2024','unknown');
  assert.ok(adapter('tensordock').parse(noDate).every(o => o.sourcePublishedAt === undefined));
});

test('native EUR is not converted, invalid/missing prices are not zero, and code is not a source', async () => {
  const html = await fixture('tensordock');
  const eur = adapter('tensordock').parse(html.replaceAll('$','€'));
  assert.equal(eur[0].currency,'EUR'); assert.equal(eur[0].hourly,2.25);
  assert.equal(adapter('tensordock').parse(html.replace('$2.25','$-2.25')).length,9);
  assert.deepEqual(adapter('tensordock').parse(`<script>${html}</script>`),[]);
  const changedCount = (await fixture('verda')).replace('1x GB300 SXM6','8x GB300 SXM6');
  assert.equal(adapter('verda').parse(changedCount).length,30);
});

test('missing price, wrong billing header and missing proven count fail closed', async () => {
  const rp = await fixture('runpod');
  assert.equal(adapter('runpod').parse(rp.replaceAll('data-secure="10.49"','data-secure=""'))[0].hourly,6.94);
  const ovh = await fixture('ovh');
  assert.deepEqual(adapter('ovh').parse(ovh.replaceAll('hour','year')),[]);
  assert.equal(adapter('ovh').parse(ovh.replace('8x B','B')).length,32);
  const td = await fixture('tensordock');
  assert.equal(adapter('tensordock').parse(td.replace('$2.25','Contact sales'))[0].gpu,'A100 SXM4 80GB');
});
