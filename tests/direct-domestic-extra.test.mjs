import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DOMESTIC_EXTRA_ADAPTERS as adapters, DOMESTIC_EXTRA_BLOCKERS as blockers } from '../src/direct-domestic-extra.mjs';
const fixture = name => readFile(new URL(`../fixtures/direct-domestic-extra/${name}`, import.meta.url), 'utf8');
const adapter = id => adapters.find(a => a.id === id);
test('extra gpufree: cents, exact marketed memory, no invented inventory', async () => {
 const source = await fixture('gpufree.json'); const rows = adapter('gpufree').parse(source);
 assert.deepEqual(rows.map(r => r.hourly), [1.98, 2.78, 2.28, 1.38, 5.99]);
 assert.equal(rows[1].memory,48); assert.equal(rows[1].gpu,'L40S 48GB');
 assert.equal(rows[0].cpu,15); assert.equal(rows[0].ram,100);
 assert.ok(rows.every(r => !Object.hasOwn(r,'availability')));
 const bad=JSON.parse(source);bad.data[0].price.strategy='RANGE';assert.throws(()=>adapter('gpufree').parse(JSON.stringify(bad)));
});
test('extra D: visible hourly column matches metadata, not monthly/banner prices', async () => {
 const source=await fixture('ddd.html');const rows=adapter('ddd').parse(source);
 assert.deepEqual(rows.map(r=>r.hourly),[1.68,.78,.67]);assert.equal(rows[0].gpu,'RTX 4090 24GB');
 assert.equal(rows[0].gpuCount,1);assert.equal(rows[0].cpu,32);assert.equal(rows[0].ram,64);
 assert.throws(()=>adapter('ddd').parse(source.replace('￥1.68','￥9.99')));
 assert.throws(()=>adapter('ddd').parse(source.replace('小时价格','日价格')));
});
test('extra space: use live API hourly rate, separate service tiers, exclude unspecified chips and CPU',async()=>{
 const rows=adapter('spacehpc').parse(await fixture('spacehpc.json'));
 assert.equal(rows.length,7);assert.deepEqual(rows.map(r=>r.hourly),[1.6,2.68,1.78,1.76,1.38,1.18,.6]);
 assert.equal(rows[1].gpu,'RTX 4090 48GB');assert.equal(rows[4].gpu,'RTX 3090 24GB');
 assert.notEqual(rows[4].variant,rows[5].variant);assert.ok(!Object.hasOwn(rows[0],'gpuCount'));
});
test('extra JSON variants are invariant to row order and price changes; invalid responses fail',async()=>{
 for(const [id,file] of [['gpufree','gpufree.json'],['spacehpc','spacehpc.json']]){
  const a=adapter(id),d=JSON.parse(await fixture(file));const before=a.parse(JSON.stringify(d));d.data.reverse();
  assert.deepEqual(a.parse(JSON.stringify(d)).map(r=>r.variant).sort(),before.map(r=>r.variant).sort());
  if(id==='gpufree') d.data.forEach(r=>r.price.price+=1);else d.data.forEach(r=>r.unitPrice+=1);
  assert.deepEqual(a.parse(JSON.stringify(d)).map(r=>r.variant).sort(),before.map(r=>r.variant).sort());
  assert.throws(()=>a.parse('{"code":401,"data":[]}'));assert.throws(()=>a.parse('<html>Login</html>'));
 }
});
test('extra contract uses canonical providers, official homepages, native prices, dated blockers',async()=>{
 const registry=JSON.parse(await readFile(new URL('../data/platforms.json',import.meta.url),'utf8'));
 const names=new Set((Array.isArray(registry)?registry:registry.platforms).map(p=>p.name));
 for(const a of adapters){assert.ok(names.has(a.provider),a.provider);assert.match(a.providerUrl,/^https:\/\//);}
 for(const b of blockers){assert.ok(names.has(b.provider),b.provider);assert.match(b.reason,/2026-11-28/);assert.ok(b.status&&b.url);}
 for(const [id,file] of [['gpufree','gpufree.json'],['ddd','ddd.html'],['spacehpc','spacehpc.json']])for(const r of adapter(id).parse(await fixture(file))){assert.equal(r.currency,'CNY');assert.equal(r.priceBasis,'per-gpu-hour');assert.equal(r.priceType,'ondemand');assert.equal(r.priceNature,'list');assert.ok(r.hourly>0);}
});
test('extra Gitee: actual official SKU rows, no host-count division, paginate through injected get',async()=>{
 const a=adapter('gitee-compute'),source=await fixture('gitee.json'),d=JSON.parse(source),rows=a.parse(source);
 assert.equal(rows.length,3);assert.deepEqual(rows.map(r=>r.hourly),[4,4,2]);
 assert.equal(rows[0].gpu,'昇腾 910B2 64GB');assert.equal(rows[2].gpu,'燧原 S60 48GB');
 assert.ok(rows.every(r=>!Object.hasOwn(r,'gpuCount')));assert.equal(rows[0].cpu,12);
 const calls=[];const result=await a.collect({get:async url=>{calls.push(url);return {status:'online',text:JSON.stringify({total:3,items:calls.length===1?d.items.slice(0,2):d.items.slice(2)})};}});
 assert.equal(result.length,3);assert.match(calls[1],/page=2$/);
 await assert.rejects(a.collect({get:async()=>({status:'timeout',text:source})}),/timeout/);
 await assert.rejects(a.collect({get:async()=>({status:'online',text:'{"total":3,"items":[]}'})}),/incomplete/);
 const reversed={...d,items:[...d.items].reverse()};assert.deepEqual(a.parse(JSON.stringify(reversed)).map(r=>r.variant).sort(),rows.map(r=>r.variant).sort());
 for(const r of d.items)r.hour_price+=1;assert.deepEqual(a.parse(JSON.stringify(d)).map(r=>r.variant),rows.map(r=>r.variant));
 const virtual={...d.items[0],product_type:'virtual_gpu'};assert.deepEqual(a.parse(JSON.stringify({total:1,items:[virtual]})),[]);
});
test('extra D: true multigpu package retains count and whole-instance resources',async()=>{
 let source=await fixture('ddd.html');source=source.replace(/data-spec="([^"]+)"/,(_,encoded)=>{const d=JSON.parse(decodeURIComponent(encoded));d.gpu_count=8;return `data-spec="${encodeURIComponent(JSON.stringify(d))}"`;});
 const row=adapter('ddd').parse(source)[0];assert.equal(row.gpuCount,8);assert.equal(row.hourly,1.68/8);assert.equal(row.cpu,32);assert.equal(row.ram,64);
});
test('extra Xiangong: anonymous read-only POST carries exact options and parses real prices',async()=>{
 const a=adapter('xiangong');assert.ok(a,'Xiangong adapter is registered');
 const source=await fixture('xiangong.json');let calls=0;
 const rows=await a.collect({get:async(url,options)=>{
  calls++;assert.equal(url,'https://api.xiangongyun.com/api/machine/list');
  assert.deepEqual(options,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"group":null}'});
  return {status:'online',text:source};
 }});
 assert.equal(calls,1);assert.equal(a.provider,'仙宫云');assert.equal(a.providerUrl,'https://www.xiangongyun.com/');
 assert.deepEqual(rows.map(r=>[r.gpu,r.memory,r.hourly]),[
  ['RTX 4090D 48GB',48,2.59],['RTX 4090 48GB',48,3.39],['RTX 4090D 24GB',24,1.59],['RTX 4090 24GB',24,1.89]
 ]);
 for(const r of rows){assert.equal(r.currency,'CNY');assert.equal(r.priceBasis,'per-gpu-hour');assert.equal(r.priceType,'ondemand');assert.equal(r.priceNature,'list');assert.equal(r.minGpuCount,1);assert.ok(!Object.hasOwn(r,'gpuCount'));}
 assert.equal(rows[0].cpu,14);assert.equal(rows[0].ram,120);assert.equal(rows[3].ram,48);
 assert.ok(!blockers.some(b=>b.provider==='仙宫云'));
});
test('extra Xiangong: reject unsupported minimum quantity; max never divides price',async()=>{
 const a=adapter('xiangong');assert.ok(a);const d=JSON.parse(await fixture('xiangong.json'));
 d.data[3].min=2;d.data[3].max=7;
 assert.throws(()=>a.parse(JSON.stringify(d)),/最小选卡数语义未支持/);
 d.data[3].min=1;
 const r=a.parse(JSON.stringify(d))[3];assert.equal(r.hourly,1.89);assert.equal(r.minGpuCount,1);assert.ok(!Object.hasOwn(r,'gpuCount'));
 assert.equal(r.cpu,14);assert.equal(r.ram,48);
});
test('extra Xiangong: stable variants survive price/order/stock changes',async()=>{
 const a=adapter('xiangong');assert.ok(a);const d=JSON.parse(await fixture('xiangong.json'));
 const before=a.parse(JSON.stringify(d)).map(r=>r.variant).sort();assert.equal(new Set(before).size,4);
 d.data.reverse();for(const r of d.data){r.price_per_hour+=1000000;r.price_per_hour_max+=1000000;r.max=0;r.data_center=[];}
 assert.deepEqual(a.parse(JSON.stringify(d)).map(r=>r.variant).sort(),before);
});
test('extra Xiangong: failed transport, auth, ambiguous prices and invalid quantities cannot yield cached offers',async()=>{
 const a=adapter('xiangong');assert.ok(a);const d=JSON.parse(await fixture('xiangong.json'));
 await assert.rejects(a.collect({get:async()=>({status:'http-401',text:JSON.stringify(d)})}),/http-401/);
 await assert.rejects(a.collect({get:async()=>{throw new Error('network failed');}}),/network failed/);
 for(const patch of [{success:false},{code:401},{data:null}])assert.throws(()=>a.parse(JSON.stringify({...d,...patch})));
 for(const patch of [{min:0},{min:1.5},{max:-1},{price_per_hour:0},{price_per_hour:9007199254740992},{price_per_hour_max:999999999}]){
  const changed=structuredClone(d);Object.assign(changed.data[0],patch);assert.throws(()=>a.parse(JSON.stringify(changed)));
 }
 assert.throws(()=>a.parse('<html>login</html>'));
 assert.deepEqual(a.parse(JSON.stringify({...d,data:[]})),[]);
});
