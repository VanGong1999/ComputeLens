import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoverageAudit } from '../src/coverage-audit.mjs';
const directory = [
  {slug:'ucloud',name:'UCloud 优刻得',pageUrl:'https://gpuprice.cn/platform/ucloud',advertisedOffers:2},
  {slug:'daytona',name:'Daytona',pageUrl:'https://gpuprice.cn/platform/daytona',advertisedOffers:9},
  {slug:'missing',name:'Missing',pageUrl:'https://gpuprice.cn/platform/missing',advertisedOffers:0}
];
const catalog = { meta:{updatedAt:'2026-11-28T01:00:00Z',directorySnapshot:{status:'online',checkedAt:'2026-11-28T01:00:00Z',entries:directory,homepage:{status:'online',platforms:[{slug:'ucloud'},{slug:'outside'}]}},sourceHealth:[
  {name:'UCloud',url:'https://gpuprice.cn/platform/ucloud',stage:'directory-detail',status:'online',officialUrl:'https://www.ucloud.cn/',parsedOfferCount:1,priceAudit:{candidateRows:2,acceptedRows:1,excludedRows:1,reasons:{'term-conversion':1}}},
  {name:'Daytona',url:'https://gpuprice.cn/platform/daytona',stage:'directory-detail',status:'online',parsedOfferCount:0,priceAudit:{candidateRows:0,acceptedRows:0,excludedRows:0,reasons:{}}}
]},offers:[{provider:'UCloud',sourceKind:'official-page',status:'observed'},{provider:'Daytona',sourceKind:'aggregate',source:'rentgpu.link'}],marketSummary:{totals:{pricedPlatforms:229,offers:1683}}};
const platforms=[{name:'UCloud',url:'https://www.ucloud.cn/',status:'online'},{name:'Daytona',url:'https://www.daytona.io/',status:'timeout'}];

test('coverage separates directory, plan, official policy, exclusions and upstream advertised totals',()=>{
  assert.equal(typeof buildCoverageAudit,'function');
  const report=buildCoverageAudit({catalog,platforms,plan:'公有云\tUCloud\tP2\n智川云\ncannlab\n魔塔modelscope'});
  assert.equal(report.directory.discovered,3);assert.equal(report.directory.registered,2);assert.deepEqual(report.directory.missing.map(e=>e.name),['Missing']);
  assert.equal(report.summary.offers,2);assert.equal(report.summary.advertisedOffers,1683);assert.equal(report.summary.parsedGpupriceOffers,1);
  assert.equal(report.planEntries.find(e=>e.name==='UCloud').status,'official');
  assert.equal(report.planEntries.find(e=>e.name==='智川云').status,'missing');
  assert.equal(report.directory.entries.find(e=>e.slug==='daytona').priceStatus,'advertised-without-rows');
  assert.equal(report.exclusions[0].reason,'term-conversion');assert.equal(report.exclusions[0].count,1);
  assert.deepEqual(report.directory.homeMissing.map(e=>e.slug),['outside']);
});

test('coverage is deterministic, input-order independent and does not mutate the supplied snapshots',()=>{
  assert.equal(typeof buildCoverageAudit,'function');
  const before=JSON.stringify(catalog);
  const a=buildCoverageAudit({catalog,platforms,plan:''});
  const reordered=structuredClone(catalog);reordered.meta.directorySnapshot.entries.reverse();reordered.meta.sourceHealth.reverse();
  assert.deepEqual(buildCoverageAudit({catalog:reordered,platforms:[...platforms].reverse(),plan:''}),a);
  assert.equal(JSON.stringify(catalog),before);
});

test('missing directory snapshot is unknown coverage, not a fabricated complete inventory',()=>{
  assert.equal(typeof buildCoverageAudit,'function');
  const r=buildCoverageAudit({catalog:{offers:[]},platforms,plan:'公有云 UCloud P2'});
  assert.equal(r.directory.status,'not-observed');assert.equal(r.directory.discovered,0);assert.equal(r.directory.completeSnapshot,false);
  assert.equal(r.planEntries[0].status,'no-price');
});

test('same display name with distinct documented domains matches distinct registry entries',()=>{
  assert.equal(typeof buildCoverageAudit,'function');
  const entries=[{slug:'one',name:'猿界算力',pageUrl:'https://gpuprice.cn/platform/one'},{slug:'two',name:'猿界算力',pageUrl:'https://gpuprice.cn/platform/two'}];
  const c={meta:{directorySnapshot:{status:'online',entries},sourceHealth:entries.map((e,i)=>({url:e.pageUrl,stage:'directory-detail',status:'online',officialUrl:`https://p${i+1}.example/`}))},offers:[]};
  const p=[{name:'猿界算力',url:'https://p1.example/'},{name:'猿界算力（two）',url:'https://p2.example/'}];
  const r=buildCoverageAudit({catalog:c,platforms:p,plan:''});assert.equal(r.directory.registered,2);assert.deepEqual(r.directory.entries.map(e=>e.registeredName),['猿界算力','猿界算力（two）']);
});
