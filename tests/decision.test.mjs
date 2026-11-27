import test from 'node:test';
import assert from 'node:assert/strict';
import {selectOffers,estimateCost,safeUrl,csvExport,matchesGpuFamily} from '../src/decision.mjs';
const rows=[{id:'a',provider:'甲',gpu:'4090',memory:24,hourly:1,monthly:null,region:'中国大陆',priceBasis:'per-gpu-hour'},{id:'b',provider:'乙',gpu:'A100',memory:80,hourly:2,monthly:900,region:'美国'},{id:'c',provider:'丙',gpu:'910B',memory:null,hourly:null,monthly:null,region:'中国大陆'}];
test('unknown values never qualify as free or sufficient memory',()=>{assert.deepEqual(selectOffers(rows,{budget:0}),[]);assert.deepEqual(selectOffers(rows,{memory:48}).map(o=>o.id),['b']);assert.deepEqual(selectOffers(rows,{monthly:1000}).map(o=>o.id),['b']);});
test('cost uses explicit billing unit and does not invent monthly discount',()=>{assert.equal(estimateCost(rows[0],100,2),200);assert.equal(estimateCost({...rows[0],priceBasis:'per-instance-hour'},100,2),null);assert.equal(estimateCost(rows[2],100),null);});
test('region and favorites intersect',()=>assert.deepEqual(selectOffers(rows,{region:'国内',favorites:true},['a','b']).map(o=>o.id),['a']));
test('external links block executable protocols and CSV escapes formulas',()=>{assert.equal(safeUrl('javascript:alert(1)'),null);assert.equal(safeUrl('https://example.com'),'https://example.com/');assert.ok(csvExport([{provider:'=1+1'}]).includes("'=1+1"));});
test('headline GPU family ignores other models mentioned in offer notes',()=>{assert.equal(matchesGpuFamily({gpu:'RTX 4090',notes:'A100 ¥9.70'},'A100'),false);assert.equal(matchesGpuFamily({gpu:'A100 80GB'},'A100'),true);assert.equal(matchesGpuFamily({gpu:'RTX A1000'},'A100'),false);});
test('CSV protects formula prefixes preceded by control characters',()=>{for(const value of ['\r=1+1','\t+1','  @SUM(A1)','\n-1'])assert.ok(csvExport([{notes:value}]).includes('"\''+value+'"'));});
test('source filter distinguishes direct sources and defaults legacy offers to aggregate',()=>{
 const offers=[{...rows[0],id:'api',sourceKind:'official-api'},{...rows[0],id:'page',sourceKind:'official-page'},{...rows[0],id:'fallback',sourceKind:'aggregate'},{...rows[0],id:'legacy'}];
 assert.deepEqual(selectOffers(offers,{sourceKind:'official'}).map(o=>o.id),['api','page']);
 assert.deepEqual(selectOffers(offers,{sourceKind:'aggregate'}).map(o=>o.id),['fallback','legacy']);
 assert.deepEqual(selectOffers(offers,{sourceKind:'官方直采',favorites:true},['page']).map(o=>o.id),['page']);
 assert.deepEqual(selectOffers(offers,{sourceKind:'聚合补缺'}).map(o=>o.id),['fallback','legacy']);
 assert.deepEqual(selectOffers(offers,{sourceKind:'official-page'}).map(o=>o.id),['page']);
});
test('instance bundles reject partial-card budgets without inferring limits for legacy offers',()=>{
 const bundle={...rows[0],hourly:2.5,gpuCount:8,minGpuCount:8,sourceKind:'official-api'};
 for(const cards of [1,4,9,12])assert.equal(estimateCost(bundle,100,cards),null,`${cards} cards cannot rent whole 8-GPU instances`);
 assert.equal(estimateCost(bundle,100,8),2000);
 assert.equal(estimateCost(bundle,100,16),4000);
 const four={...bundle,gpuCount:4,minGpuCount:4};
 assert.equal(estimateCost(four,100,6),null);assert.equal(estimateCost(four,100,4),1000);
 assert.equal(estimateCost({...bundle,gpuCount:1,minGpuCount:1},100,3),750);
 assert.equal(estimateCost({...rows[0],gpuCount:8},100,1),100,'unknown aggregate bundle rules stay unknown');
 assert.equal(estimateCost({...bundle,minGpuCount:null},100,1),250);
});
test('CSV preserves native variant and explicit minimum GPU bundle',()=>{
 const lines=csvExport([{provider:'Demo',gpu:'H100',variant:'SXM',minGpuCount:8}]).replace(/^\ufeff/,'').split('\r\n').map(line=>line.split(',').map(v=>v.slice(1,-1)));
 assert.ok(lines[0].includes('minGpuCount'));assert.ok(lines[0].includes('variant'));
 assert.equal(lines[1][lines[0].indexOf('minGpuCount')],'8');assert.equal(lines[1][lines[0].indexOf('variant')],'SXM');
});
