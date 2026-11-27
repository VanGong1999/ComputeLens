import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CFGPU_ADAPTERS as adapters} from '../src/direct-cfgpu.mjs';
const fixture=name=>readFile(new URL(`../fixtures/direct-cfgpu/${name}.json`,import.meta.url),'utf8');
const adapter=type=>adapters.find(a=>a.id===`cfgpu-${type}`);
test('cfgpu: real container and VM rows retain native hourly price and service identity',async()=>{
 const c=adapter('container').parse(await fixture('container')),v=adapter('vm').parse(await fixture('vm'));
 assert.deepEqual(c.map(r=>r.hourly),[1.79,1.79,2.99,.59,9.99]);assert.deepEqual(v.map(r=>r.hourly),[1.79,1.99]);
 assert.equal(c[0].gpu,'A100 PCIe 40GB');assert.equal(v[1].gpu,'A100 PCIe 40GB');assert.equal(c[4].gpu,'HGX H800 80GB');
 assert.equal(c[1].gpu,'RTX 4090 24GB');assert.notEqual(c[1].variant,v[0].variant);
 assert.equal(c[0].ram,85);assert.equal(c[1].cpu,17);assert.ok(!Object.hasOwn(c[0],'cpu'));
 assert.match(c[3].notes,/60 核 ARM CPU/);assert.ok(!Object.hasOwn(c[3],'cpu'));
 for(const r of [...c,...v]){
  assert.equal(r.currency,'CNY');assert.equal(r.priceBasis,'per-gpu-hour');assert.equal(r.priceType,'ondemand');assert.equal(r.priceNature,'list');
  for(const k of ['gpuCount','minGpuCount','location','region','availability','stock','disk'])assert.ok(!Object.hasOwn(r,k),k);
  assert.match(r.notes,/首页展示价/);assert.match(r.notes,/登录/);
 }
});
test('cfgpu: only exact anonymous read-only POST endpoints through injected get',async()=>{
 const registry=JSON.parse(await readFile(new URL('../data/platforms.json',import.meta.url),'utf8'));
 assert.ok(registry.some(p=>p.name==='骋风算力'));
 for(const type of ['container','vm']){
  const a=adapter(type),text=await fixture(type);let calls=0;
  assert.equal(a.provider,'骋风算力');assert.equal(a.providerUrl,'https://www.cfgpu.com/');assert.equal(a.kind,'official-api');
  const rows=await a.collect({get:async(url,options)=>{calls++;assert.equal(url,`https://www.cfgpu.com/api/cpi/${type}/list.json`);assert.deepEqual(options,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});return {status:'online',text};}});
  assert.equal(calls,1);assert.equal(rows.length,type==='container'?5:2);
  await assert.rejects(a.collect({get:async()=>({status:'http-401',text})}),/http-401/);
 }
});
test('cfgpu: bare-metal monthly teasers and non-hour units cannot become hourly prices',async()=>{
 const bare=await fixture('bare_metal');for(const a of adapters)assert.deepEqual(a.parse(bare),[]);
 const d=JSON.parse(await fixture('container'));
 for(const unit of ['/台/月','/台/小时','/卡/天']){const changed=structuredClone(d);changed.content[0].priceUnit=unit;assert.throws(()=>adapter('container').parse(JSON.stringify(changed)));}
 for(const price of ['6xxx','1.79起','-1','Infinity']){const changed=structuredClone(d);changed.content[0].price=price;assert.throws(()=>adapter('container').parse(JSON.stringify(changed)));}
});
test('cfgpu: attribute units, stable IDs, error responses and empty responses',async()=>{
 const a=adapter('container'),d=JSON.parse(await fixture('container')),before=a.parse(JSON.stringify(d));
 d.content.reverse();for(const r of d.content){r.sort+=100;r.price='3.21';r.attribute.reverse();}
 assert.deepEqual(a.parse(JSON.stringify(d)).map(r=>r.variant).sort(),before.map(r=>r.variant).sort());
 d.content[0].attribute.find(x=>x.key==='内存').value='243 GB';
 assert.ok(!Object.hasOwn(a.parse(JSON.stringify(d))[0],'ram'));
 d.content[0].attribute.find(x=>x.key==='显存').value='unknown';assert.equal(a.parse(JSON.stringify(d))[0].memory,null);
 for(const changed of [{...d,success:false},{...d,errorCode:'AUTH_REQUIRED'},{...d,content:null}])assert.throws(()=>a.parse(JSON.stringify(changed)));
 assert.deepEqual(a.parse(JSON.stringify({...d,content:[]})),[]);assert.throws(()=>a.parse('<html>login</html>'));
});
