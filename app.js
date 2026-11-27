import {selectOffers,estimateCost,number,safeUrl,csvExport,matchesGpuFamily} from './src/decision.mjs';
import {sourceCoverage,sourceBadge,bundleBadge,sourceSummary,sourceRows,originalTimeLabel,originalPricing,quoteLinks,platformCard} from './src/presentation.mjs';
import {renderExtra,bindExtra,gpuDetail} from './src/screens.mjs';
import {renderUtilities,bindUtilities} from './src/utility-screens.mjs';
const $=s=>document.querySelector(s);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const show=v=>v===null||v===undefined||v===''||(Array.isArray(v)&&!v.length)?'未披露':e(Array.isArray(v)?v.join(' · '):v);
const money=v=>number(v)===null?'未披露':'¥'+Number(v).toFixed(2);
const date=v=>v&&!isNaN(Date.parse(v))?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'时间未披露';
const link=(url,label)=>safeUrl(url)?'<a href="'+e(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+e(label)+' ↗</a>':'<span class="hint">链接待核实</span>';
function saved(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
const comparisonSaved=saved('computelens-compare',[]);
const state={offers:[],platforms:[],meta:{},knowledge:{},specs:{gpus:[]},profiles:{providers:[]},history:{snapshots:[]},compare:new Set(Array.isArray(comparisonSaved)?comparisonSaved.filter(x=>typeof x==='string').slice(0,4):[]),favorites:saved('computelens-favorites',[]),onlyFavorites:false,pages:{国内:1,海外:1},loading:false};
if(!Array.isArray(state.favorites))state.favorites=[];
const filterIds=['query','region','chip','gpu','memory','cards','budget','monthly','priceType','sourceKind','cpu','ram','disk','network','software','deployment','multi','stock','sort'];
function filters(){return Object.fromEntries(filterIds.map(k=>[k,$('#'+k)?.type==='checkbox'?$('#'+k).checked:$('#'+k)?.value]).concat([['favorites',state.onlyFavorites]]));}
function notify(text){$('#notice').textContent=text;setTimeout(()=>$('#notice').textContent='',3500);}
async function read(path){const r=await fetch(path+'?v='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
function applySnapshot(data){
 if(data.schemaVersion!==3||!Array.isArray(data.catalog?.offers)||!Array.isArray(data.platforms))throw Error('快照结构无效');
 const c=data.catalog;
 if(c.offers.some(o=>o.currency!=='CNY'||o.priceBasis!=='per-gpu-hour'))throw Error('报价币种或计费单位无效');
 state.offers=c.offers;state.platforms=data.platforms;state.meta=c.meta||{};state.knowledge=data.knowledge||{};state.toolbox=data.toolbox??state.toolbox??{links:[],commands:[]};state.audit=data.audit??state.audit;state.specs=data.specs||{gpus:[]};state.profiles=data.profiles||{providers:[]};if(data.history)state.history=data.history;
 if($('#gpu')){const old=$('#gpu').value;$('#gpu').innerHTML='<option>全部</option>'+[...new Set(c.offers.map(o=>o.gpu))].sort().map(g=>'<option>'+e(g)+'</option>').join('');$('#gpu').value=[...$('#gpu').options].some(o=>o.value===old)?old:'全部';}
 // A cached HTML snapshot may predate a selected offer; do not erase user choices.
 $('#updatedAt').textContent='快照任务时间：'+date(c.meta?.updatedAt);
}
function renderAll(){renderMetrics();renderMarket();renderCompare();renderDirectory();renderKnowledge();renderExtra(state);renderUtilities(state);}
async function load(){
 if(state.loading)return;state.loading=true;$('#refresh').disabled=true;$('#syncState').textContent='● 保留当前快照 · 后台检查中';
 try{const data=await read('./data/site.json');if(Date.parse(data.catalog?.meta?.updatedAt)>=Date.parse(state.meta.updatedAt)||!state.offers.length){applySnapshot(data);persist('computelens-snapshot-v3',data);}renderAll();$('#syncState').textContent='● 快照已同步 · 5 分钟后检查';$('#loadWarning').hidden=true;
 if(document.body.dataset.page==='terminal')try{state.history=await read('./data/history.json');renderExtra(state);}catch{}
 }catch(err){$('#syncState').textContent='● 保留已采集快照 · 更新暂不可用';$('#loadWarning').hidden=false;$('#loadWarning').textContent='后台更新未成功，当前报价仍可查看和筛选。'+err.message;}
 finally{state.loading=false;$('#refresh').disabled=false;}
}
function renderMetrics(){
 if(!$('#metrics'))return;
 const coverage=sourceCoverage(state.offers);
 const metrics=[['收录平台',state.platforms.length,'含独立服务入口'],['可比报价',state.offers.length,'参考报价 · 非成交保证'],['官方直采报价',coverage.officialOffers,'本轮直采；历史直采 '+coverage.staleOfficialOffers+' 条另计'],['聚合补缺报价',coverage.aggregateOffers,'包含来源类型未记录的旧报价'],['直采平台',coverage.directProviders,'至少一条本轮直采报价'],['已收藏',state.favorites.length,'保存在当前浏览器']];
 $('#metrics').innerHTML=metrics.map(([label,v,note])=>'<div class="metric"><span>'+label+'</span><strong>'+v+'</strong><small>'+note+'</small></div>').join('');
}
function providerUrl(o){return safeUrl(o.providerUrl)||safeUrl(state.platforms.find(p=>p.name===o.provider)?.url);}
const typeName=t=>({ondemand:'按量',spot:'竞价 / 抢占',night:'夜间',monthly:'包月'}[t]||t||'计费待核实');
function renderOffer(o){
 const stale=!o.updatedAt||!Number.isFinite(Date.parse(o.updatedAt))||Date.now()-Date.parse(o.updatedAt)>86400000||/stale|reference|seed/.test(o.status||'');
 return '<article class="offer"><div class="offer-head"><div><h3>'+e(o.gpu)+'</h3><div class="provider">'+e(o.provider)+'</div></div><div class="price">'+money(o.hourly)+'<small> / 卡时</small></div></div><div class="offer-spec"><span class="badge">'+show(o.memory)+' GB</span><span class="badge">'+e(typeName(o.priceType))+'</span><span class="badge">'+show(o.location||o.region)+'</span>'+(stale?'<span class="badge warn">参考 / 需复核</span>':'')+'</div><div class="offer-spec"><span class="badge">'+e(({available:'来源报告有货',scarce:'来源报告紧张',unavailable:'来源报告无货'}[o.availability])||'库存未披露')+'</span></div><p class="notes">'+e(o.notes||'配置、计费与活动条件请核对来源页面。')+'</p>'+sourceSummary(o)+'<div class="offer-actions"><label><input type="checkbox" data-compare="'+e(o.id)+'" '+(state.compare.has(o.id)?'checked':'')+'>加入对比</label><button data-favorite="'+e(o.id)+'" aria-label="收藏 '+e(o.provider)+' '+e(o.gpu)+'" aria-pressed="'+state.favorites.includes(o.id)+'">'+(state.favorites.includes(o.id)?'★':'☆')+'</button><button data-detail="'+e(o.id)+'">详细配置</button>'+quoteLinks(o,providerUrl(o))+'<a href="calculator.html?offer='+encodeURIComponent(o.id)+'">计算费用 →</a></div></article>';
}
function renderGraph(rows){
 if(!$('#resourceGraph'))return;
 const providers=[...new Set(rows.map(o=>o.provider))].slice(0,12),gpus=[...new Set(rows.filter(o=>providers.includes(o.provider)).map(o=>o.gpu))].slice(0,10);
 const height=Math.max(220,providers.length*32+30,gpus.length*36+30);
 const lines=rows.filter(o=>providers.includes(o.provider)&&gpus.includes(o.gpu)).map(o=>'<line x1="260" y1="'+(30+providers.indexOf(o.provider)*32)+'" x2="650" y2="'+(30+gpus.indexOf(o.gpu)*36)+'" stroke="#51dfeb" stroke-opacity=".14"/>').join('');
 $('#resourceGraph').innerHTML='<svg viewBox="0 0 940 '+height+'" role="img" aria-label="平台和 GPU 报价关系">'+lines+providers.map((p,i)=>'<circle cx="260" cy="'+(30+i*32)+'" r="4" fill="#51dfeb"/><text x="245" y="'+(34+i*32)+'" text-anchor="end" fill="#b9cce0" font-size="12">'+e(p)+'</text>').join('')+gpus.map((g,i)=>'<circle cx="650" cy="'+(30+i*36)+'" r="6" fill="#7ae9b4"/><text x="670" y="'+(34+i*36)+'" fill="#7ae9b4" font-size="12">'+e(g)+'</text>').join('')+'</svg><div class="presets">'+gpus.map(g=>'<button data-graph-gpu="'+e(g)+'">'+e(g)+'</button>').join('')+'</div>';
}
function renderMarket(){
 if(!$('#marketResults'))return;
 const selected=selectOffers(state.offers,filters(),state.favorites);renderGraph(selected);$('#resultCount').textContent='匹配 '+selected.length+' / '+state.offers.length+' 条 · 默认价格从低到高';
 $('#marketResults').innerHTML=['国内','海外'].map(region=>{
   const rows=selected.filter(o=>(region==='国内')===/中国|国内/.test(o.region));const pages=Math.max(1,Math.ceil(rows.length/6));state.pages[region]=Math.min(state.pages[region],pages);const page=state.pages[region];
   return '<div class="market-column '+(region==='海外'?'overseas':'')+'"><h3 class="column-title">'+region+'算力 <span>'+rows.length+' 条</span></h3>'+ (rows.slice((page-1)*6,page*6).map(renderOffer).join('')||'<p class="empty">暂无匹配报价。放宽筛选条件可查看其他资源。</p>')+'<div class="pagination"><button data-page="'+region+'" data-step="-1" '+(page===1?'disabled':'')+'>上一页</button><span>'+page+' / '+pages+'</span><button data-page="'+region+'" data-step="1" '+(page===pages?'disabled':'')+'>下一页</button></div></div>';
 }).join('');
}
function renderCompare(){
 const rows=[...state.compare].map(id=>state.offers.find(o=>o.id===id)).filter(Boolean);$('#compareDock').hidden=!rows.length;$('#compareCount').textContent=rows.length+' / 4 个方案';
 if(!$('#comparison'))return;
 if(!rows.length){$('#comparison').innerHTML='<p class="empty">勾选报价卡片中的“加入对比”，最多同时比较 4 个方案。</p>';return;}
 const hours=number($('#hours').value),cards=number($('#planCards').value),extra=number($('#extraCost').value);
 const cost=o=>hours===null||hours<=0||cards===null||cards<1||extra===null||extra<0?null:estimateCost(o,hours,cards);
 const fields=[['每卡每小时',o=>money(o.hourly)],['估算总费用',o=>'<span class="cost">'+(cost(o)===null?'无法估算':money(cost(o)+extra))+'</span>'],['正式包月报价',o=>money(o.monthly)],['单卡显存',o=>show(o.memory)+' GB'],['实例GPU数',o=>show(o.gpuCount)],['整机起租约束',o=>bundleBadge(o)||(number(o.minGpuCount)===1?'1 卡起租':'未披露')],['CPU 核 / 内存 GB / 磁盘 GB',o=>[show(o.cpu),show(o.ram),show(o.disk)].join(' / ')],['数据中心',o=>show(o.location||o.region)],['部署形态',o=>show(o.deployment)],['网络互联',o=>show(o.interconnect)],['软件栈',o=>show(o.framework)],['驱动 / CUDA / CANN',o=>[show(o.driver),show(o.cuda),show(o.cann)].join(' / ')],['多机训练',o=>o.multiNode===true?'支持':o.multiNode===false?'不支持':'未验证'],['库存',o=>number(o.stock)!==null?show(o.stock)+'（来源数量）':show(o.availability)],['计费类型',o=>e(typeName(o.priceType))],['计费与优惠条件',o=>show(o.notes)],['采集方式',sourceBadge],['报价来源',o=>show(o.source)],['本站采集时间',o=>date(o.collectedAt)],['报价观测／上游原始时间',o=>originalTimeLabel(o)+'：'+date(o.updatedAt)],['原币与折算',o=>e(originalPricing(o))],['补缺／历史保留原因',o=>sourceRows(o).find(([label])=>['聚合补缺原因','历史直采保留原因'].includes(label))?.[1]||'不适用'],['官方采集状态',o=>show(o.officialStatus)]];
 $('#comparison').innerHTML='<p><a href="calculator.html">打开完整费用计算器 →</a></p><p class="hint">跨卡型的费用比较不代表性能比较。CPU、内存与存储未披露时，不推断为已包含；包月价不由小时价推算。整机报价按起租卡数的整数倍估算；例如 8 卡整机仅可按 8、16 等卡数计算，不满足约束时显示“无法估算”。</p><div class="table-wrap"><table><thead><tr><th>比较维度</th>'+rows.map(o=>'<th>'+e(o.provider)+'<br>'+e(o.gpu)+'<br>'+quoteLinks(o,providerUrl(o))+'</th>').join('')+'</tr></thead><tbody>'+fields.map(([label,fn])=>'<tr><th>'+label+'</th>'+rows.map(o=>'<td>'+fn(o)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
let directoryPage=1;
function renderDirectory(){
 if(!$('#directory'))return;
 const query=$('#platformQuery').value.toLowerCase(),list=state.platforms.filter(p=>[p.name,p.description,p.region,p.status,p.pricingStatus?.status,p.pricingStatus?.reason].join(' ').toLowerCase().includes(query));
 const pages=Math.max(1,Math.ceil(list.length/24));directoryPage=Math.min(directoryPage,pages);
 $('#directorySummary').textContent='已收录 '+state.platforms.length+' 个平台；匹配 '+list.length+' 个。每页 24 个，官网与报价状态分别记录。';
 $('#directory').innerHTML=list.slice((directoryPage-1)*24,directoryPage*24).map(platformCard).join('')||'<p class="empty">没有匹配的平台。</p>';
 $('#directoryPages').innerHTML='<button data-directory-step="-1" '+(directoryPage===1?'disabled':'')+'>上一页</button><span>'+directoryPage+' / '+pages+'</span><button data-directory-step="1" '+(directoryPage===pages?'disabled':'')+'>下一页</button>';
}
function renderKnowledge(){
 const k=state.knowledge;
 if($('#deals'))$('#deals').innerHTML=(k.promotions||[]).map(p=>'<article class="card"><span class="badge warn">'+show(p.status)+'</span><h3>'+e(p.provider)+' · '+e(p.title)+'</h3><p>'+e(p.summary)+'</p><dl><dt>适用条件</dt><dd>'+show(p.conditions)+'</dd><dt>期限</dt><dd>'+show(p.expiry)+'</dd></dl>'+link(p.sourceUrl,'查看活动原文')+'<p>核查 '+date(p.checkedAt)+'</p></article>').join('')||'<p class="empty">暂未获得可核验的活动条款。</p>';
 const fields=['chip','framework','version','driver','cann','precision','models','training','status','notes'];
 if($('#compatibility'))$('#compatibility').innerHTML='<table><thead><tr>'+['芯片','框架','版本','驱动','CANN','精度','模型','训练','验证状态','说明','来源'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+(k.compatibility||[]).map(r=>'<tr>'+fields.map(f=>'<td>'+show(r[f])+'</td>').join('')+'<td>'+link(r.sourceUrl,'文档')+'</td></tr>').join('')+'</tbody></table>';
 if($('#guideList'))$('#guideList').innerHTML=(k.guides||[]).map(g=>'<article class="card"><span class="badge">'+show(g.audience)+'</span><h3>'+e(g.title)+'</h3><p>'+e(g.summary)+'</p>'+link(g.url,'阅读指南')+'</article>').join('');
}
function detail(id){
 const o=state.offers.find(o=>o.id===id);if(!o)return;
 const fields=[['地区',o.location||o.region],['单卡显存 GB',o.memory],['实例GPU数',o.gpuCount],['起租GPU数',o.minGpuCount],['CPU',o.cpu],['内存 GB',o.ram],['磁盘 GB',o.disk],['包月 ¥',o.monthly],['库存数量',o.stock],['来源可用性',o.availability],['互联',o.interconnect],['框架',o.framework],['驱动',o.driver],['CUDA / CANN',[o.cuda,o.cann].filter(Boolean)]];
 $('#detailBody').innerHTML='<h2>'+e(o.provider)+' · '+e(o.gpu)+'</h2>'+bundleBadge(o)+'<p class="price">'+money(o.hourly)+' / 卡时</p><p>'+show(o.notes)+'</p><dl>'+fields.map(([label,v])=>'<dt>'+label+'</dt><dd>'+show(v)+'</dd>').join('')+sourceRows(o).map(([label,value])=>'<dt>'+label+'</dt><dd>'+value+'</dd>').join('')+'</dl><p>'+quoteLinks(o,providerUrl(o))+'</p><span class="url">'+show(providerUrl(o)||o.sourceUrl)+'</span>';$('#detail').showModal();
}
filterIds.forEach(id=>$('#'+id)?.addEventListener('input',()=>{state.pages={国内:1,海外:1};renderMarket();}));
function reset(){for(const id of filterIds){const el=$('#'+id);if(!el)continue;if(el.type==='checkbox')el.checked=false;else if(el.tagName==='SELECT')el.selectedIndex=0;else el.value='';}state.onlyFavorites=false;$('#favoriteOnly')?.setAttribute('aria-pressed','false');state.pages={国内:1,海外:1};}
$('#reset')?.addEventListener('click',()=>{reset();renderMarket();});
$('#favoriteOnly')?.addEventListener('click',()=>{state.onlyFavorites=!state.onlyFavorites;$('#favoriteOnly').setAttribute('aria-pressed',state.onlyFavorites);state.pages={国内:1,海外:1};renderMarket();});
document.addEventListener('click',event=>{
 const t=event.target.closest('button');if(!t)return;
 if(t.dataset.detail)detail(t.dataset.detail);
 if(t.dataset.favorite){state.favorites=state.favorites.includes(t.dataset.favorite)?state.favorites.filter(id=>id!==t.dataset.favorite):[...state.favorites,t.dataset.favorite];persist('computelens-favorites',state.favorites);renderMarket();renderMetrics();}
 if(t.dataset.page){state.pages[t.dataset.page]+=Number(t.dataset.step);renderMarket();}
 if(t.dataset.directoryStep){directoryPage+=Number(t.dataset.directoryStep);renderDirectory();$('#platforms').scrollIntoView();}
 if(t.dataset.preset){reset();const p=t.dataset.preset;if(p==='student')$('#budget').value=2;if(p==='image')$('#memory').value=24;if(p==='llm')$('#memory').value=48;if(p==='ascend')$('#chip').value='ascend';renderMarket();}
});
$('#marketResults')?.addEventListener('change',event=>{const id=event.target.dataset.compare;if(!id)return;if(event.target.checked){if(state.compare.size>=4){event.target.checked=false;notify('最多比较 4 个方案，请先在方案比价页移除。');return;}state.compare.add(id);}else state.compare.delete(id);persist('computelens-compare',[...state.compare]);renderCompare();});
$('#clearCompare')?.addEventListener('click',()=>{state.compare.clear();persist('computelens-compare',[]);renderCompare();renderMarket();});
for(const id of ['hours','planCards','extraCost'])$('#'+id)?.addEventListener('input',renderCompare);
$('#platformQuery')?.addEventListener('input',()=>{directoryPage=1;renderDirectory();});
$('#closeDetail')?.addEventListener('click',()=>$('#detail').close());
$('#export')?.addEventListener('click',()=>{const blob=new Blob([csvExport(selectOffers(state.offers,filters(),state.favorites))],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='computelens-quotes.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
function memoryEstimate(){if(!$('#memoryEstimate'))return null;const size=number($('#modelSize').value),bits=number($('#modelBits').value),overhead=number($('#modelOverhead').value);const value=size>0&&bits>0&&overhead!==null&&overhead>=0?size*bits/8+overhead:null;$('#memoryEstimate').textContent=value===null?'请输入有效参数':value.toFixed(1)+' GB';$('#applyMemory').disabled=value===null;return value;}
for(const id of ['modelSize','modelBits','modelOverhead'])$('#'+id)?.addEventListener('input',memoryEstimate);
$('#applyMemory')?.addEventListener('click',()=>{const value=memoryEstimate();if(value!==null)location.href='index.html?memory='+Math.ceil(value)+'#market';});
function start(){
 try{
  const embedded=JSON.parse($('#bootstrap').textContent);applySnapshot(embedded);
  const cached=saved('computelens-snapshot-v3',null);if(cached?.schemaVersion===3&&Date.parse(cached.catalog?.meta?.updatedAt)>Date.parse(state.meta.updatedAt)){try{applySnapshot(cached);}catch{}}
  const query=new URLSearchParams(location.search);if($('#gpu')&&[...$('#gpu').options].some(o=>o.value===query.get('gpu')))$('#gpu').value=query.get('gpu');if($('#memory')&&Number(query.get('memory'))>0)$('#memory').value=query.get('memory');
  renderAll();bindExtra(state);bindUtilities(state);memoryEstimate();
  if(document.body.dataset.page==='gpus'&&query.get('gpu'))gpuDetail(state,query.get('gpu'));
  $('#syncState').textContent='● 已显示采集快照 · 无需等待网络';
 }catch(err){$('#loadWarning').hidden=false;$('#loadWarning').textContent='交互初始化失败，已保留静态快照。'+err.message;}
 $('#refresh')?.addEventListener('click',load);setTimeout(load,500);setInterval(load,300000);
}
start();
