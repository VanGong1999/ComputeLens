import {selectOffers,estimateCost,number,safeUrl,csvExport,matchesGpuFamily} from './src/decision.mjs';
const $=s=>document.querySelector(s);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const show=v=>v===null||v===undefined||v===''||(Array.isArray(v)&&!v.length)?'未披露':e(Array.isArray(v)?v.join(' · '):v);
const money=v=>number(v)===null?'未披露':'¥'+Number(v).toFixed(2);
const date=v=>v&&!isNaN(Date.parse(v))?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'时间未披露';
const link=(url,label)=>safeUrl(url)?'<a href="'+e(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+e(label)+' ↗</a>':'<span class="hint">链接待核实</span>';
function saved(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
const state={offers:[],platforms:[],meta:{},knowledge:{},compare:new Set(),favorites:saved('computelens-favorites',[]),onlyFavorites:false,pages:{国内:1,海外:1},loading:false};
if(!Array.isArray(state.favorites))state.favorites=[];
const filterIds=['query','region','chip','gpu','memory','cards','budget','monthly','priceType','cpu','ram','disk','network','software','deployment','multi','stock','sort'];
function filters(){return Object.fromEntries(filterIds.map(k=>[k,$('#'+k).type==='checkbox'?$('#'+k).checked:$('#'+k).value]).concat([['favorites',state.onlyFavorites]]));}
function notify(text){$('#notice').textContent=text;setTimeout(()=>$('#notice').textContent='',3500);}
async function read(path){const r=await fetch(path+'?v='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
async function load(){
  if(state.loading)return;state.loading=true;$('#refresh').disabled=true;$('#syncState').textContent='正在检查更新…';
  try{
    const [c,p,k]=await Promise.all([read('./data/catalog.json'),read('./data/platforms.json'),read('./data/knowledge.json').catch(()=>null)]);
    if(!Array.isArray(c.offers)||!Array.isArray(p))throw Error('目录格式无效');
    if(c.offers.some(o=>o.currency!=='CNY'||o.priceBasis!=='per-gpu-hour'))throw Error('报价币种或计费单位无效');
    state.offers=c.offers;state.platforms=p;state.meta=c.meta||{};if(k)state.knowledge=k;
    const old=$('#gpu').value;$('#gpu').innerHTML='<option>全部</option>'+[...new Set(c.offers.map(o=>o.gpu))].sort().map(g=>'<option>'+e(g)+'</option>').join('');$('#gpu').value=[...$('#gpu').options].some(o=>o.value===old)?old:'全部';
    const ids=new Set(c.offers.map(o=>o.id));state.compare=new Set([...state.compare].filter(id=>ids.has(id)));
    $('#syncState').textContent='● 快照已加载 · 每 5 分钟检查';
    $('#updatedAt').textContent='最近采集任务：'+date(c.meta?.updatedAt);
  renderMetrics();renderMarket();renderCompare();renderDirectory();renderKnowledge();
  }catch(err){$('#syncState').textContent='更新失败 · 5 分钟后重试';if(!state.offers.length)$('#marketResults').innerHTML='<p class="empty">无法加载目录。请通过网站地址或本地 HTTP 服务访问，稍后将自动重试。</p>';}
  finally{state.loading=false;$('#refresh').disabled=false;}
}
function renderMetrics(){
  const o=state.offers,providers=new Set(o.map(x=>x.provider)),native=o.filter(x=>/ascend|domestic/.test(x.chip||'')),priced=o.filter(x=>number(x.hourly)!==null);
  const metrics=[['已收录平台',state.platforms.length,'含待接入与公开资料'],['可比较报价',priced.length,'保留来源计费类型'],['有报价的平台',providers.size,'独立于官网访问状态'],['国内报价',o.filter(x=>/中国|国内/.test(x.region)).length,'人民币参考价'],['国产算力',native.length,'芯片与版本分别核对'],['已收藏',state.favorites.length,'保存在当前浏览器']];
  $('#metrics').innerHTML=metrics.map(([label,v,note])=>'<div class="metric"><span>'+label+'</span><strong>'+v+'</strong><small>'+note+'</small></div>').join('');
  $('#focusPrices').innerHTML=['4090','A100','910B'].map(g=>{const candidates=selectOffers(o.filter(x=>matchesGpuFamily(x,g)),{region:'国内'}).filter(x=>number(x.hourly)!==null),x=candidates[0];return '<div><span>'+g+'</span><strong>'+money(x?.hourly)+'</strong><small>'+e(x?.provider||'暂无公开报价')+'</small><small>'+e(x?.gpu||'')+'</small><small>'+e(typeName(x?.priceType))+' · 参考报价</small></div>';}).join('');
  const counts=[['有报价',providers.size],['目录平台',state.platforms.length],['未披露库存数量',o.filter(x=>number(x.stock)===null).length]];
  const failed=state.meta.errors||[],coverage=state.meta.coverage||{};
  $('#coverage').innerHTML=counts.map(([label,n])=>'<div class="coverage-row"><span>'+label+'</span><b>'+n+'</b></div>').join('')+'<div class="coverage-bar"><i style="width:'+Math.min(100,providers.size/Math.max(1,state.platforms.length)*100)+'%"></i></div><p class="hint">以原始报价时间判断新鲜度；可访问状态不是实时库存。</p><details><summary>采集诊断 · '+failed.length+' 条异常记录</summary><div class="source-health"><p>可读取官网 '+show(coverage.reachableHomepages)+' / 已确认网址 '+show(coverage.officialUrls)+'</p>'+failed.slice(0,40).map(f=>'<p>'+e(f.name||f.source||'来源')+' · '+e(f.status||f.stage||'解析')+'<br>'+e(f.message||f.error||'')+'</p>').join('')+(failed.length>40?'<p>其余记录保存在数据文件。</p>':'')+'<a href="./data/catalog.json" target="_blank" rel="noopener">查看完整采集记录 ↗</a></div></details>';
  const news=[...new Map((state.meta.rssItems||[]).filter(n=>/GPU|NPU|CUDA|CANN|算力|显卡|推理|训练|data.?cent(er|re)|inference|accelerator|vLLM|SGLang/i.test(n.title)&&safeUrl(n.link)&&!/^.*\/(undefined|null)(\/|$)/.test(n.link)).map(n=>[n.link,n])).values()].sort((a,b)=>(Date.parse(b.pubDate)||0)-(Date.parse(a.pubDate)||0));
  $('#news').innerHTML=news.slice(0,4).map(n=>'<div class="news-item" title="'+e(n.title)+'">'+link(n.link,n.title)+'<small class="date">'+date(n.pubDate)+'</small></div>').join('')||'<p class="hint">暂无可核验 RSS 更新。</p>';
}
function providerUrl(o){return safeUrl(o.providerUrl)||safeUrl(state.platforms.find(p=>p.name===o.provider)?.url);}
const typeName=t=>({ondemand:'按量',spot:'竞价 / 抢占',night:'夜间',monthly:'包月'}[t]||t||'计费待核实');
function renderOffer(o){
 const stale=!o.updatedAt||!Number.isFinite(Date.parse(o.updatedAt))||Date.now()-Date.parse(o.updatedAt)>86400000||/stale|reference|seed/.test(o.status||'');
 return '<article class="offer"><div class="offer-head"><div><h3>'+e(o.gpu)+'</h3><div class="provider">'+e(o.provider)+'</div></div><div class="price">'+money(o.hourly)+'<small> / 卡时</small></div></div><div class="offer-spec"><span class="badge">'+show(o.memory)+' GB</span><span class="badge">'+e(typeName(o.priceType))+'</span><span class="badge">'+show(o.location||o.region)+'</span>'+(stale?'<span class="badge warn">参考 / 需复核</span>':'')+'</div><div class="offer-spec"><span class="badge">'+e(o.source||'来源待核实')+'</span><span class="badge">'+e(({available:'来源报告有货',scarce:'来源报告紧张',unavailable:'来源报告无货'}[o.availability])||'库存未披露')+'</span></div><p class="notes">'+e(o.notes||'配置、计费与活动条件请核对来源页面。')+'</p><span class="date">报价时间 '+date(o.updatedAt)+'</span><div class="offer-actions"><label><input type="checkbox" data-compare="'+e(o.id)+'" '+(state.compare.has(o.id)?'checked':'')+'>加入对比</label><button data-favorite="'+e(o.id)+'" aria-label="收藏 '+e(o.provider)+' '+e(o.gpu)+'" aria-pressed="'+state.favorites.includes(o.id)+'">'+(state.favorites.includes(o.id)?'★':'☆')+'</button><button data-detail="'+e(o.id)+'">详细配置</button>'+link(providerUrl(o)||o.sourceUrl,providerUrl(o)?'平台官网':'报价来源')+'</div></article>';
}
function renderGraph(rows){
 const providers=[...new Set(rows.map(o=>o.provider))].slice(0,12),gpus=[...new Set(rows.filter(o=>providers.includes(o.provider)).map(o=>o.gpu))].slice(0,10);
 const height=Math.max(220,providers.length*32+30,gpus.length*36+30);
 const lines=rows.filter(o=>providers.includes(o.provider)&&gpus.includes(o.gpu)).map(o=>'<line x1="260" y1="'+(30+providers.indexOf(o.provider)*32)+'" x2="650" y2="'+(30+gpus.indexOf(o.gpu)*36)+'" stroke="#51dfeb" stroke-opacity=".14"/>').join('');
 $('#resourceGraph').innerHTML='<svg viewBox="0 0 940 '+height+'" role="img" aria-label="平台和 GPU 报价关系">'+lines+providers.map((p,i)=>'<circle cx="260" cy="'+(30+i*32)+'" r="4" fill="#51dfeb"/><text x="245" y="'+(34+i*32)+'" text-anchor="end" fill="#b9cce0" font-size="12">'+e(p)+'</text>').join('')+gpus.map((g,i)=>'<circle cx="650" cy="'+(30+i*36)+'" r="6" fill="#7ae9b4"/><text x="670" y="'+(34+i*36)+'" fill="#7ae9b4" font-size="12">'+e(g)+'</text>').join('')+'</svg><div class="presets">'+gpus.map(g=>'<button data-graph-gpu="'+e(g)+'">'+e(g)+'</button>').join('')+'</div>';
}
function renderMarket(){
 const selected=selectOffers(state.offers,filters(),state.favorites);renderGraph(selected);$('#resultCount').textContent='匹配 '+selected.length+' / '+state.offers.length+' 条 · 默认价格从低到高';
 $('#marketResults').innerHTML=['国内','海外'].map(region=>{
   const rows=selected.filter(o=>(region==='国内')===/中国|国内/.test(o.region));const pages=Math.max(1,Math.ceil(rows.length/12));state.pages[region]=Math.min(state.pages[region],pages);const page=state.pages[region];
   return '<div class="market-column '+(region==='海外'?'overseas':'')+'"><h3 class="column-title">'+region+'算力 <span>'+rows.length+' 条</span></h3>'+ (rows.slice((page-1)*12,page*12).map(renderOffer).join('')||'<p class="empty">暂无匹配报价。放宽筛选条件可查看其他资源。</p>')+'<div class="pagination"><button data-page="'+region+'" data-step="-1" '+(page===1?'disabled':'')+'>上一页</button><span>'+page+' / '+pages+'</span><button data-page="'+region+'" data-step="1" '+(page===pages?'disabled':'')+'>下一页</button></div></div>';
 }).join('');
}
function renderCompare(){
 const rows=[...state.compare].map(id=>state.offers.find(o=>o.id===id)).filter(Boolean);$('#compareDock').hidden=!rows.length;$('#compareCount').textContent=rows.length+' / 4 个方案';
 if(!rows.length){$('#comparison').innerHTML='<p class="empty">勾选报价卡片中的“加入对比”，最多同时比较 4 个方案。</p>';return;}
 const hours=number($('#hours').value),cards=number($('#planCards').value),extra=number($('#extraCost').value);
 const cost=o=>hours===null||hours<=0||cards===null||cards<1||extra===null||extra<0?null:estimateCost(o,hours,cards);
 const fields=[['每卡每小时',o=>money(o.hourly)],['估算总费用',o=>'<span class="cost">'+(cost(o)===null?'无法估算':money(cost(o)+extra))+'</span>'],['正式包月报价',o=>money(o.monthly)],['单卡显存',o=>show(o.memory)+' GB'],['可租 GPU 数',o=>show(o.gpuCount)],['CPU 核 / 内存 GB / 磁盘 GB',o=>[show(o.cpu),show(o.ram),show(o.disk)].join(' / ')],['数据中心',o=>show(o.location||o.region)],['部署形态',o=>show(o.deployment)],['网络互联',o=>show(o.interconnect)],['软件栈',o=>show(o.framework)],['驱动 / CUDA / CANN',o=>[show(o.driver),show(o.cuda),show(o.cann)].join(' / ')],['多机训练',o=>o.multiNode===true?'支持':o.multiNode===false?'不支持':'未验证'],['库存',o=>number(o.stock)!==null?show(o.stock)+'（来源数量）':show(o.availability)],['计费类型',o=>e(typeName(o.priceType))],['计费与优惠条件',o=>show(o.notes)],['原始报价时间',o=>date(o.updatedAt)],['来源',o=>link(o.sourceUrl,o.source||'原始来源')]];
 $('#comparison').innerHTML='<p class="hint">跨卡型的费用比较不代表性能比较。CPU、内存与存储未披露时，不推断为已包含；包月价不由小时价推算。</p><div class="table-wrap"><table><thead><tr><th>比较维度</th>'+rows.map(o=>'<th>'+e(o.provider)+'<br>'+e(o.gpu)+'<br>'+link(providerUrl(o)||o.sourceUrl,'访问网站')+'</th>').join('')+'</tr></thead><tbody>'+fields.map(([label,fn])=>'<tr><th>'+label+'</th>'+rows.map(o=>'<td>'+fn(o)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
let directoryPage=1;
function renderDirectory(){
 const query=$('#platformQuery').value.toLowerCase(),list=state.platforms.filter(p=>[p.name,p.description,p.region,p.status].join(' ').toLowerCase().includes(query));
 const pages=Math.max(1,Math.ceil(list.length/24));directoryPage=Math.min(directoryPage,pages);
 $('#directorySummary').textContent='已收录 '+state.platforms.length+' 个平台；匹配 '+list.length+' 个。每页 24 个，官网与报价状态分别记录。';
 $('#directory').innerHTML=list.slice((directoryPage-1)*24,directoryPage*24).map(p=>'<article class="card"><h3>'+e(p.name)+' <span class="badge">'+show(p.region)+'</span></h3><p>'+e(p.description||'公开介绍待补充；价格与库存以官方控制台为准。')+'</p><div class="links">'+link(p.url,'官网')+(p.pricingUrl?' '+link(p.pricingUrl,'价格'):'')+(p.promoUrl?' '+link(p.promoUrl,'活动'):'')+(p.rssUrl?' '+link(p.rssUrl,'RSS'):'')+'</div><span class="url">'+show(p.url)+'</span><p>访问状态：'+show(p.status)+' · '+date(p.checkedAt)+'</p></article>').join('')||'<p class="empty">没有匹配的平台。</p>';
 $('#directoryPages').innerHTML='<button data-directory-step="-1" '+(directoryPage===1?'disabled':'')+'>上一页</button><span>'+directoryPage+' / '+pages+'</span><button data-directory-step="1" '+(directoryPage===pages?'disabled':'')+'>下一页</button>';
}
function renderKnowledge(){
 const k=state.knowledge;
 $('#deals').innerHTML=(k.promotions||[]).map(p=>'<article class="card"><span class="badge warn">'+show(p.status)+'</span><h3>'+e(p.provider)+' · '+e(p.title)+'</h3><p>'+e(p.summary)+'</p><dl><dt>适用条件</dt><dd>'+show(p.conditions)+'</dd><dt>期限</dt><dd>'+show(p.expiry)+'</dd></dl>'+link(p.sourceUrl,'查看活动原文')+'<p>核查 '+date(p.checkedAt)+'</p></article>').join('')||'<p class="empty">暂未获得可核验的活动条款。</p>';
 const fields=['chip','framework','version','driver','cann','precision','models','training','status','notes'];
 $('#compatibility').innerHTML='<table><thead><tr>'+['芯片','框架','版本','驱动','CANN','精度','模型','训练','验证状态','说明','来源'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+(k.compatibility||[]).map(r=>'<tr>'+fields.map(f=>'<td>'+show(r[f])+'</td>').join('')+'<td>'+link(r.sourceUrl,'文档')+'</td></tr>').join('')+'</tbody></table>';
 $('#guideList').innerHTML=(k.guides||[]).map(g=>'<article class="card"><span class="badge">'+show(g.audience)+'</span><h3>'+e(g.title)+'</h3><p>'+e(g.summary)+'</p>'+link(g.url,'阅读指南')+'</article>').join('');
}
function detail(id){
 const o=state.offers.find(o=>o.id===id);if(!o)return;
 const fields=[['地区',o.location||o.region],['单卡显存 GB',o.memory],['GPU 数量',o.gpuCount],['CPU',o.cpu],['内存 GB',o.ram],['磁盘 GB',o.disk],['包月 ¥',o.monthly],['库存数量',o.stock],['来源可用性',o.availability],['互联',o.interconnect],['框架',o.framework],['驱动',o.driver],['CUDA / CANN',[o.cuda,o.cann].filter(Boolean)],['报价时间',date(o.updatedAt)],['来源',o.source]];
 $('#detailBody').innerHTML='<h2>'+e(o.provider)+' · '+e(o.gpu)+'</h2><p class="price">'+money(o.hourly)+' / 卡时</p><p>'+show(o.notes)+'</p><dl>'+fields.map(([label,v])=>'<dt>'+label+'</dt><dd>'+show(v)+'</dd>').join('')+'</dl><p>'+link(providerUrl(o),'平台官网')+' · '+link(o.sourceUrl,'报价原文')+'</p><span class="url">'+show(providerUrl(o)||o.sourceUrl)+'</span>';$('#detail').showModal();
}
filterIds.forEach(id=>$('#'+id).addEventListener('input',()=>{state.pages={国内:1,海外:1};renderMarket();}));
function reset(){for(const id of filterIds){const el=$('#'+id);if(el.type==='checkbox')el.checked=false;else if(el.tagName==='SELECT')el.selectedIndex=0;else el.value='';}state.onlyFavorites=false;$('#favoriteOnly').setAttribute('aria-pressed','false');state.pages={国内:1,海外:1};}
$('#reset').onclick=()=>{reset();renderMarket();};$('#favoriteOnly').onclick=()=>{state.onlyFavorites=!state.onlyFavorites;$('#favoriteOnly').setAttribute('aria-pressed',state.onlyFavorites);state.pages={国内:1,海外:1};renderMarket();};
document.addEventListener('click',event=>{
 const t=event.target.closest('button');if(!t)return;
 if(t.dataset.detail)detail(t.dataset.detail);
 if(t.dataset.graphGpu){$('#gpu').value=t.dataset.graphGpu;state.pages={国内:1,海外:1};renderMarket();$('#market').scrollIntoView();}
 if(t.dataset.favorite){state.favorites=state.favorites.includes(t.dataset.favorite)?state.favorites.filter(id=>id!==t.dataset.favorite):[...state.favorites,t.dataset.favorite];persist('computelens-favorites',state.favorites);renderMarket();renderMetrics();}
 if(t.dataset.page){state.pages[t.dataset.page]+=Number(t.dataset.step);renderMarket();}
 if(t.dataset.directoryStep){directoryPage+=Number(t.dataset.directoryStep);renderDirectory();$('#platforms').scrollIntoView();}
 if(t.dataset.preset){reset();const p=t.dataset.preset;if(p==='student')$('#budget').value=2;if(p==='image')$('#memory').value=24;if(p==='llm')$('#memory').value=48;if(p==='ascend')$('#chip').value='ascend';renderMarket();}
});
$('#marketResults').addEventListener('change',event=>{const id=event.target.dataset.compare;if(!id)return;if(event.target.checked){if(state.compare.size>=4){event.target.checked=false;notify('最多比较 4 个方案，请先移除一个。');return;}state.compare.add(id);}else state.compare.delete(id);renderCompare();});
$('#clearCompare').onclick=()=>{state.compare.clear();renderCompare();renderMarket();};
for(const id of ['hours','planCards','extraCost'])$('#'+id).addEventListener('input',renderCompare);
$('#platformQuery').addEventListener('input',()=>{directoryPage=1;renderDirectory();});
$('#closeDetail').onclick=()=>$('#detail').close();
$('#export').onclick=()=>{const blob=new Blob([csvExport(selectOffers(state.offers,filters(),state.favorites))],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='computelens-quotes.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('#refresh').onclick=load;load();setInterval(load,300000);
function memoryEstimate(){const size=number($('#modelSize').value),bits=number($('#modelBits').value),overhead=number($('#modelOverhead').value);const value=size>0&&bits>0&&overhead!==null&&overhead>=0?size*bits/8+overhead:null;$('#memoryEstimate').textContent=value===null?'请输入有效参数':value.toFixed(1)+' GB';$('#applyMemory').disabled=value===null;return value;}
for(const id of ['modelSize','modelBits','modelOverhead'])$('#'+id).addEventListener('input',memoryEstimate);
$('#applyMemory').onclick=()=>{const value=memoryEstimate();if(value!==null){$('#memory').value=Math.ceil(value);renderMarket();$('#market').scrollIntoView();}};memoryEstimate();
