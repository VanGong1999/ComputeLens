import test from 'node:test';
import assert from 'node:assert/strict';
import {mergePrices, normalizeDirect, collectDirect, parseExchangeRates,applyDirectPricing,fetchOfficialResource} from '../src/direct-pricing.mjs';

const now='2026-11-28T00:00:00Z';
const base={id:'agg1',provider:'Demo',gpu:'RTX 4090',memory:24,priceType:'ondemand',region:'海外',hourly:1,currency:'CNY',priceBasis:'per-gpu-hour',source:'rentgpu.link',updatedAt:'2026-11-26T00:00:00Z'};
const direct={...base,id:'official1',hourly:2,sourceKind:'official-page',source:'Demo 官方定价',collectedAt:now,updatedAt:now};
test('official price wins even when aggregator cheaper; other GPU and spot fallback remain',()=>{
 const result=mergePrices([base,{...base,id:'spot',priceType:'spot'},{...base,id:'other',gpu:'RTX 3090'}],[direct],[],now);
 assert.deepEqual(result.map(o=>o.id),['official1','spot','other']);
 assert.equal(result[1].sourceKind,'aggregate');assert.match(result[1].fallbackReason,/机型|计费/);
 assert.equal(result[1].updatedAt,base.updatedAt);
});
test('different variant, memory or explicit region cannot suppress fallback',()=>{
 const a={...base,gpu:'H100 SXM',memory:80,region:'us-east'};
 const ds=[{...direct,gpu:'H100 PCIe',memory:80,region:'us-east'},{...direct,gpu:'H100 SXM',memory:80,region:'eu-west'}];
 assert.equal(mergePrices([a],ds,[],now).filter(o=>o.sourceKind==='aggregate').length,1);
});
test('stale direct never shadows current aggregate; failed source keeps stale quote only if no alternative',()=>{
 const stale={...direct,status:'stale'};
 const result=mergePrices([base],[],[stale,{...stale,id:'old3090',gpu:'RTX 3090'}],now);
 assert.equal(result.length,2);assert.equal(result[0].sourceKind,'aggregate');assert.equal(result[1].status,'stale');
 assert.equal(result[1].updatedAt,stale.updatedAt);
});
test('conversion keeps original currency, precision, units and dated FX provenance',()=>{
 const adapter={id:'demo',provider:'Demo',url:'https://example.com/pricing',kind:'official-page'};
 const raw={gpu:'RTX 4090',memory:24,gpuCount:1,hourly:0.23,currency:'USD',priceBasis:'per-gpu-hour',priceType:'ondemand'};
 const o=normalizeDirect(raw,adapter,{name:'Demo',url:'https://example.com',region:'海外'},now,{date:'2026-11-27',rates:{CNY:1,USD:7.2},sourceUrl:'https://fx.example'});
 assert.equal(o.hourly,1.656);assert.equal(o.originalHourly,.23);assert.equal(o.exchangeRate,7.2);assert.equal(o.exchangeRateDate,'2026-11-27');assert.equal(o.currency,'CNY');
 assert.throws(()=>normalizeDirect({...raw,priceBasis:'per-instance-hour'},adapter,{},now,{}),/单位/);
 assert.throws(()=>normalizeDirect(raw,adapter,{},now,{}),/汇率/);
 assert.throws(()=>normalizeDirect({...raw,hourly:null},adapter,{},now,{}),/价格/);
});
test('FX accepts only valid dated finite reference rates',()=>{
 const fx=parseExchangeRates({base:'EUR',date:'2026-11-27',rates:{USD:1.1,CNY:7.7}},now);
 assert.equal(fx.rates.USD,7);assert.equal(fx.rates.EUR,7.7);
 assert.throws(()=>parseExchangeRates({base:'EUR',date:'2020-01-01',rates:{USD:1,CNY:7}},now),/日期/);
 assert.throws(()=>parseExchangeRates({base:'EUR',date:'2026-11-27',rates:{USD:0,CNY:7}},now),/汇率/);
});
test('collector isolates parse failures, uses real fetch time and distinguishes empty results',async()=>{
 const adapters=[{id:'a',provider:'Demo',url:'https://demo.test',kind:'official-page',parse:()=>[{gpu:'T4',hourly:1,currency:'CNY',priceBasis:'per-gpu-hour',priceType:'ondemand'}]}, {id:'b',provider:'Empty',url:'https://empty.test',kind:'official-page',parse:()=>[]},{id:'c',provider:'Bad',url:'https://bad.test',kind:'official-api',parse:()=>{throw Error('schema changed');}}];
 const result=await collectDirect({adapters,now,get:async url=>({url,status:'online',checkedAt:now,text:'x'}),platforms:[]});
 assert.equal(result.offers.length,1);assert.equal(result.offers[0].updatedAt,now);assert.equal(result.health[1].status,'no-public-price');assert.equal(result.health[2].status,'parse-error');
 assert.equal(mergePrices([base],[],[],now,result.health)[0].sourceKind,'aggregate');
});
test('suppressed aggregate candidates stay available for later fallback and coverage excludes stale direct',()=>{
 const result={catalog:{meta:{updatedAt:now,sourceHealth:[],errors:[],coverage:{}},offers:[base]},platforms:[{name:'Demo'}]};
 const merged=applyDirectPricing(result,{offers:[direct],health:[{name:'Demo',status:'online',checkedAt:now}]});
 assert.equal(merged.catalog.aggregateOffers.length,1);assert.equal(merged.catalog.offers.length,1);
 assert.equal(merged.catalog.meta.coverage.aggregateOffers,0);assert.equal(merged.platforms[0].pricingStatus.officialOffers,1);
 const failed=applyDirectPricing({catalog:{meta:{updatedAt:now,sourceHealth:[],errors:[],coverage:{}},offers:[base]},platforms:[{name:'Demo'}]},{offers:[],health:[{name:'Demo',status:'http-403'}]},merged.catalog);
 assert.equal(failed.catalog.offers[0].id,base.id);assert.equal(failed.catalog.meta.coverage.officialOffers,0);
});
test('memory suffix alias matches but different memory does not',()=>{
 assert.equal(mergePrices([{...base,gpu:'NVIDIA RTX4090 24GB'}],[direct]).length,1);
 assert.equal(mergePrices([{...base,gpu:'RTX4090 48GB',memory:48}],[direct]).length,2);
});
test('provider origin region labels do not block preference; explicit datacenters remain separate',()=>{
 assert.equal(mergePrices([{...base,region:'中国'}],[{...direct,region:'国内'}]).length,1);
 assert.equal(mergePrices([{...base,region:'北美'}],[direct]).length,1);
 assert.equal(mergePrices([{...base,location:'us-east'}],[{...direct,location:'eu-west'}]).length,2);
});
test('eight-GPU bundles cannot suppress single-card or unknown-card aggregator quotes',()=>{
 const multi={...direct,gpuCount:8,minGpuCount:8};
 assert.equal(mergePrices([base],[multi]).length,2);
 assert.equal(mergePrices([{...base,gpuCount:8}],[multi]).length,1);
});
test('published historical/typical tables stay diagnostic and cannot replace current fallback',async()=>{
 const result=await collectDirect({adapters:[{id:'typical',provider:'Demo',url:'https://example.com',kind:'official-page',parse:()=>[{gpu:'RTX 4090',memory:24,hourly:.1,currency:'CNY',priceBasis:'per-gpu-hour',priceType:'ondemand',priceNature:'typical',sourcePublishedAt:'2024-07-24'}]}],get:async()=>({status:'online',checkedAt:now,text:''})});
 assert.equal(result.offers.length,0);assert.equal(result.references.length,1);assert.equal(result.health[0].status,'no-current-price');
 const merged=mergePrices([base],result.offers,[],now,result.health);
 assert.equal(merged[0].id,base.id);assert.match(merged[0].fallbackReason,/历史/);
});
test('reference rows cannot erase active rows with same SKU, or re-enter through stale history',async()=>{
 const raw={gpu:'T4',hourly:1,currency:'CNY',priceBasis:'per-gpu-hour',priceType:'ondemand'};
 const a={id:'a',provider:'Demo',url:'https://example.com',kind:'official-page',parse:()=>[raw,{...raw,priceNature:'typical'}]};
 const result=await collectDirect({adapters:[a],get:async()=>({status:'online',checkedAt:now,text:''})});
 assert.equal(result.offers.length,1);assert.equal(result.references.length,1);
 assert.equal(mergePrices([],[],[{...direct,priceNature:'typical'}]).length,0);
});
test('known configuration conflicts remain fallbacks; one adapter success does not erase another failed adapter history',()=>{
 assert.equal(mergePrices([{...base,variant:'secure'}],[{...direct,variant:'community'}]).length,2);
 assert.equal(mergePrices([{...base,cpu:8}],[{...direct,cpu:4}]).length,2);
 const old={...direct,adapterId:'h100',gpu:'H100'};
 const health=[{name:'Demo',adapter:'a100',status:'online'},{name:'Demo',adapter:'h100',status:'http-403'}];
 assert.equal(mergePrices([],[],[old],now,health).length,1);
});
test('official GET retries transient failures once but never retries auth failures',async()=>{
 let calls=0;const r=await fetchOfficialResource('https://example.com',{fetchImpl:async()=>{calls++;return calls===1?new Response('',{status:503}):new Response('prices');}});
 assert.equal(calls,2);assert.equal(r.status,'online');assert.equal(r.attempts.length,2);
 calls=0;const denied=await fetchOfficialResource('https://example.com',{fetchImpl:async()=>{calls++;return new Response('',{status:401});}});
 assert.equal(calls,1);assert.equal(denied.status,'http-401');
});

test('public read-only POST options reach transport through collector and retain bounds',async()=>{
 const requests=[];
 const options={method:'POST',headers:{'content-type':'application/json'},body:'{"group":null}'};
 const adapter={id:'public-post',provider:'Public',url:'https://example.com/prices',kind:'official-api',async collect({get}){const r=await get(this.url,options);assert.equal(r.status,'online');return [{gpu:'RTX 4090',hourly:1.89,currency:'CNY',priceBasis:'per-gpu-hour',priceType:'ondemand'}];}};
 const r=await collectDirect({adapters:[adapter],get:(url,request)=>fetchOfficialResource(url,{...request,timeoutMs:1000,fetchImpl:async(url,init)=>{requests.push({url,init});return new Response('{}');}})});
 assert.equal(r.offers.length,1);assert.equal(requests.length,1);
 assert.equal(requests[0].init.method,'POST');assert.equal(requests[0].init.body,options.body);
 assert.equal(requests[0].init.headers['content-type'],'application/json');
 assert.ok(requests[0].init.headers['user-agent'].includes('Compute-Insight'));
 assert.ok(requests[0].init.signal instanceof AbortSignal);
});
