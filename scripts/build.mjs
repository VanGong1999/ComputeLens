import {mkdir,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {e,money,snapshotCard,sources,show,sourceCoverage,sourceLabel,platformCard} from '../src/presentation.mjs';
import {isDomestic,minima,valueRanking} from '../src/market.mjs';
import {sitePages} from '../src/site-pages.mjs';
import {recoveryScript} from '../src/recovery-script.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),dist=resolve(root,'dist');
const read=p=>readFile(resolve(root,p),'utf8');
const json=async(p,fallback)=>{try{return JSON.parse(await read(p));}catch(err){if(err.code==='ENOENT'&&fallback!==undefined)return fallback;throw err;}};
const [catalog,platforms,knowledge,specs,profiles,history]=await Promise.all([json('data/catalog.json'),json('data/platforms.json'),json('data/knowledge.json'),json('data/gpu-specs.json',{gpus:[]}),json('data/provider-profiles.json',{providers:[]}),json('data/history.json',{snapshots:[]})]);
const toolbox=await json('data/toolbox.json',{links:[],commands:[]});
const audit=await json('data/coverage-audit.json',null);
const pages=sitePages(await read('templates/sections.html'),toolbox,audit);
const compactOffers=catalog.offers.map(o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==null&&!(Array.isArray(v)&&!v.length))));
const coverage={...catalog.meta.coverage,...sourceCoverage(catalog.offers)};
const compact={schemaVersion:3,catalog:{meta:{updatedAt:catalog.meta.updatedAt,coverage,pricePolicy:catalog.meta.pricePolicy,exchangeRates:catalog.meta.exchangeRates,sourceHealth:catalog.meta.sourceHealth||[],errors:catalog.meta.errors.slice(0,50),rssItems:[]},offers:compactOffers},platforms,knowledge,specs,profiles,toolbox,audit};
await rm(dist,{recursive:true,force:true});await mkdir(resolve(dist,'assets'),{recursive:true});await mkdir(resolve(dist,'data'));
const assets=new Map();
async function asset(path){const abs=resolve(root,path);if(assets.has(abs))return assets.get(abs);let body=await readFile(abs,'utf8');const imports=[...body.matchAll(/from\s*['"](\.[^'"]+)['"]/g)];for(const m of imports){const dep=await asset(relative(root,resolve(dirname(abs),m[1])));body=body.replace(m[0],m[0].replace(m[1],'./'+dep));}const hash=createHash('sha256').update(body).digest('hex').slice(0,12),ext=path.split('.').at(-1),name=path.split('/').at(-1).replace(/\.[^.]+$/,'')+'.'+hash+'.'+ext;await writeFile(resolve(dist,'assets',name),body);assets.set(abs,name);return name;}
const app=await asset('app.js'),css=await asset('dashboard.css');
const version=createHash('sha256').update(app+'|'+css+'|'+catalog.meta.updatedAt).digest('hex').slice(0,16);
await writeFile(resolve(dist,'version.json'),JSON.stringify({id:version,updatedAt:catalog.meta.updatedAt}));
await writeFile(resolve(dist,'data/toolbox.json'),JSON.stringify(toolbox));
await writeFile(resolve(dist,'data/coverage-audit.json'),JSON.stringify(audit));
await writeFile(resolve(dist,'data/site.json'),JSON.stringify(compact));await writeFile(resolve(dist,'data/history.json'),JSON.stringify(history));
for(const file of ['catalog.json','platforms.json','knowledge.json'])await copyFile(resolve(root,'data',file),resolve(dist,'data',file));
for(const file of ['gpu-specs.json','provider-profiles.json']){try{await copyFile(resolve(root,'data',file),resolve(dist,'data',file));}catch(err){if(err.code!=='ENOENT')throw err;}}
await copyFile(resolve(root,'favicon.svg'),resolve(dist,'favicon.svg'));await writeFile(resolve(dist,'.nojekyll'),'');
const header=p=>'<header><a class="brand" href="index.html"><span class="logo">◈</span><div>算力洞察平台<span>COMPUTELENS / GPU INTELLIGENCE</span></div></a><nav aria-label="主导航">'+pages.map(x=>'<a href="'+x.file+'" '+(x.key===p.key?'aria-current="page"':'')+'>'+x.name+'</a>').join('')+'</nav><a class="github" href="https://github.com/VanGong1999/ComputeLens" target="_blank" rel="noopener">GitHub ↗</a></header>';
function fallback(p,body){
 if(p.key==='market'){
 const stats=[['收录平台',platforms.length],['可比报价',catalog.offers.length],['官方直采报价',coverage.officialOffers],['聚合补缺报价',coverage.aggregateOffers],['直采平台',coverage.directProviders],['历史直采报价',coverage.staleOfficialOffers]];
 body=body.replace('<div id="metrics" class="metrics"></div>','<div id="metrics" class="metrics">'+stats.map(([k,v])=>'<div class="metric"><span>'+k+'</span><strong>'+v+'</strong><small>已采集快照</small></div>').join('')+'</div>');
 body=body.replace('<div id="lowestGrid" class="lowest-grid"></div>','<div id="lowestGrid" class="lowest-grid">'+minima(catalog.offers).slice(0,18).map(o=>'<a class="mini-quote" href="index.html?gpu='+encodeURIComponent(o.gpu)+'#market"><span>'+e(o.gpu)+'</span><b>'+money(o.hourly)+'<small>/卡时</small></b><small>'+e(o.provider)+' · '+sourceLabel(o)+(o.minGpuCount>1?' · '+o.minGpuCount+'卡整机起租':'')+'</small></a>').join('')+'</div>');
 body=body.replace('<p>正在加载完整目录，无需搜索。</p>', ['国内','海外'].map(r=>'<div class="market-column"><h3 class="column-title">'+r+'算力 · 已采集快照</h3>'+catalog.offers.filter(o=>(r==='国内')===isDomestic(o)).sort((a,b)=>a.hourly-b.hourly).slice(0,6).map(o=>snapshotCard({...o,providerUrl:o.providerUrl||platforms.find(p=>p.name===o.provider)?.url})).join('')+'</div>').join('')).replace('正在加载报价…',catalog.offers.length+' 条已采集报价');
 }
 if(p.key==='gpus')body=body.replace('<div id="gpuCards" class="cards"></div>','<div id="gpuCards" class="cards">'+specs.gpus.slice(0,18).map(g=>'<article class="card"><h3>'+e(g.name)+'</h3><p>'+e(g.summary)+'</p><p>显存 '+show(g.memoryGB)+' GB · 带宽 '+show(g.bandwidthGBs)+' GB/s</p><p>'+sources(g.sources)+'</p></article>').join('')+'</div>');
 if(p.key==='value')body=body.replace('<tbody id="valueRows"></tbody>','<tbody id="valueRows">'+valueRanking(catalog.offers,specs.gpus).map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+e(r.spec.name)+'</td><td>'+r.capacity+' TFLOPS</td><td>'+show(r.spec.memoryGB)+' GB</td><td>'+show(r.spec.bandwidthGBs)+'</td><td>'+money(r.offer.hourly)+(r.offer.minGpuCount>1?'<br>'+r.offer.minGpuCount+'卡整机起租':'')+'</td><td>¥'+r.cost.toFixed(4)+'</td><td>'+e(r.offer.provider)+' · '+sourceLabel(r.offer)+'</td><td>'+sources(r.spec.sources)+'</td></tr>').join('')+'</tbody>');
 if(p.key==='providers')body=body.replace('<div id="directory" class="cards"></div>','<div id="directory" class="cards">'+platforms.slice(0,24).map(platformCard).join('')+'</div>').replace('<p class="hint" id="directorySummary"></p>','<p class="hint" id="directorySummary">已收录 '+platforms.length+' 个平台；静态快照显示前 24 个，启用交互后可筛选与翻页。</p>');
 return body;
}
for(const p of pages){
 const embedded={...compact,audit:p.key==='providers'?audit:null,toolbox:['tools','commands'].includes(p.key)?toolbox:{links:[],commands:[]},platforms:p.key==='providers'?platforms:platforms.map(({name,url,region})=>({name,url,region})),knowledge:['deals','guides'].includes(p.key)?knowledge:{},profiles:p.key==='providers'?profiles:{providers:[]},specs:['gpus','value','recommend'].includes(p.key)?specs:{gpus:[]}};
 if(['deals','guides','watch','providers','tools','commands'].includes(p.key))embedded.catalog={...compact.catalog,offers:[]};
 if(p.key==='terminal')embedded.history=history;
 const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="'+e(p.desc)+'"><title>'+p.name+' · 算力洞察平台</title><script>'+recoveryScript(version)+'</script><link rel="icon" href="favicon.svg"><link rel="stylesheet" href="assets/'+css+'"></head><body data-page="'+p.key+'">'+header(p)+'<main><div class="intro"><div><p class="eyebrow">'+p.eyebrow+'</p><h1>'+p.title+'</h1><p>'+p.desc+'</p></div><div class="sync"><span id="syncState" role="status">● 已显示采集快照</span><small id="updatedAt">快照任务时间 '+e(catalog.meta.updatedAt)+'</small><button id="refresh">检查最新快照 ↻</button></div></div><div id="loadWarning" role="status" hidden></div>'+fallback(p,p.body)+'<footer><strong>算力洞察平台</strong><p>官方优先：优先采集官方接口与公开页面，未覆盖部分使用聚合补缺。聚合来源鸣谢：<a href="https://rentgpu.link/api/prices" target="_blank" rel="noopener">rentgpu.link · CC BY 4.0</a> · <a href="https://gpuprice.cn" target="_blank" rel="noopener">GPU价网</a>。报价和芯片参数均可追溯。快照并非秒级实时库存，下单前核对配置、计费类型、库存与最终价格。</p><p>先展示已采集快照，后台检查更新；浏览器每5分钟同步，采集任务计划每15分钟运行，时效受上游与排队影响。</p><a href="data/catalog.json">完整来源与采集诊断</a></footer></main><div id="compareDock" class="compare-dock" hidden><span id="compareCount"></span><a href="compare.html">查看比价与预算 →</a></div><div id="notice" role="status"></div><dialog id="detail"><button id="closeDetail" aria-label="关闭详情">×</button><div id="detailBody"></div></dialog><noscript><p class="fallback-notice">当前显示已生成的静态快照；启用 JavaScript 后可筛选、比价和自动刷新。</p></noscript><script id="bootstrap" type="application/json">'+JSON.stringify(embedded).replaceAll('<','\\u003c')+'</script><script type="module" src="assets/'+app+'"></script></body></html>';
 await writeFile(resolve(dist,p.file),html);
}
console.log('Built '+pages.length+' pages with embedded snapshots and content-hashed assets in dist/');
