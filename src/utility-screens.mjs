import {calculateRental} from './calculator.mjs';
import {e,money,show,link,sourceLabel,date} from './presentation.mjs';
import {toolCards,commandCards} from './utility-pages.mjs';
import {coveragePanel} from './coverage-view.mjs';
const $=s=>document.querySelector(s);
const fields={mode:'calcMode',rate:'calcRate',cards:'calcCards',minCards:'calcMinCards',days:'calcDays',hoursPerDay:'calcHours',quantumMinutes:'calcQuantum',budget:'calcBudget',storageGB:'calcStorageGB',storageFreeGB:'calcStorageFreeGB',storageRate:'calcStorageRate',storageUnit:'calcStorageUnit',storageDays:'calcStorageDays',egressGB:'calcEgressGB',egressRate:'calcEgressRate',extraHourly:'calcExtraHourly',fixedCost:'calcFixed',discountPercent:'calcDiscount',promoCredit:'calcPromoCredit',taxPercent:'calcTax'};
let quoteId='',automaticRate=false,result=null;
const values=()=>Object.fromEntries(Object.entries(fields).map(([k,id])=>[k,$('#'+id).value]));
function selected(s){return s.offers.find(o=>o.id===quoteId);}
function setQuote(s,adjustCards=false){const q=selected(s);$('#calcMinCards').disabled=Boolean(q);if(q)$('#calcMinCards').value=q.minGpuCount||1;else if(adjustCards)$('#calcMinCards').value=1;if(q&&automaticRate)$('#calcRate').value=$('#calcMode').value==='monthly'?(q.monthly??''):q.hourly;if(q&&adjustCards)$('#calcCards').value=Math.max(Number($('#calcCards').value)||1,q.minGpuCount||1);renderCalculation(s);}
function renderPicker(s){
 const select=$('#calcOffer');if(!select)return;
 const query=$('#calcQuery').value.toLowerCase();
 const rows=s.offers.filter(o=>o.currency==='CNY'&&o.priceBasis==='per-gpu-hour'&&[o.provider,o.gpu,o.variant].join(' ').toLowerCase().includes(query)).sort((a,b)=>a.hourly-b.hourly);
 const q=selected(s);if(q&&!rows.some(o=>o.id===q.id))rows.unshift(q);
 select.innerHTML='<option value="">手动填写 · 示例非平台报价</option>'+rows.map(o=>`<option value="${e(o.id)}">${e(o.provider)} · ${e(o.gpu)} · ${money(o.hourly)}/卡时 · ${sourceLabel(o)}${o.minGpuCount>1?' · '+o.minGpuCount+'卡起':''}${o.variant?' · '+e(o.variant):''}</option>`).join('');
 if(quoteId&&q)select.value=quoteId;
 setQuote(s);
}
function renderCalculation(s){
 if(!$('#calcResult'))return;
 const q=selected(s);
 $('#calcSource').innerHTML=q?`${e(q.provider)} · ${e(q.gpu)} · ${sourceLabel(q)} · 快照价 ${money(q.hourly)}/卡时 · ${date(q.updatedAt)} · ${link(q.sourceUrl,'报价依据')}<p>${e(q.notes||'')}</p><p>${automaticRate?'当前按所选报价自动填价':'单价已手动调整，请核对计费单位与优惠条件'}；CPU/存储/流量是否包含请看原文。${$('#calcMode').value==='monthly'&&q.monthly==null?'此来源未披露正式包月价，请输入官网确认的包月金额。':''}</p>`:quoteId?'原报价已不在当前快照中，保留输入值作为手动估算；请重新选择来源。':'手动输入：金额和折扣由你填写，不代表任一平台的当前报价。';
 result=calculateRental(values());$('#calcExport').disabled=Boolean(result.errors.length);
 if(result.errors.length){$('#calcResult').innerHTML=`<div class="empty" role="alert">${result.errors.map(e).join('<br>')}</div>`;return;}
 const rows=[['GPU费用（额外折扣后）',result.compute],['计费存储',result.storage],['出网流量',result.egress],['开机附加费用',result.additional],['一次性费用',result.fixed],['优惠券抵扣',-result.promoCredit],['税费',result.tax]];
 $('#calcResult').innerHTML=`<div class="total-cost">${money(result.total)}</div><p class="hint">实际开机 ${result.hours.toFixed(2)} 小时 · 进位后 ${result.billedHours.toFixed(2)} 小时 · ${result.billableStorage} GB 存储计费</p><dl class="cost-breakdown">${rows.map(([name,v])=>`<dt>${name}</dt><dd>${money(v)}</dd>`).join('')}<dt>GPU折扣</dt><dd>−${money(result.discount)}</dd><dt>平均每天</dt><dd>${money(result.daily)}</dd>${result.balance===null?'':`<dt>${result.balance<0?'超出预算':'剩余预算'}</dt><dd class="${result.balance<0?'up':'down'}">${money(Math.abs(result.balance))}</dd>`}</dl><p class="hint">总额先按完整精度计算再四舍五入；分项显示可能有分位差。CPU、内存、网络等未披露附加费用需自行补入。</p>`;
}
function renderRecommendation(s){
 if(!$('#recommendForm'))return;
 const size=Number($('#recSize').value),bits=Number($('#recBits').value),context=Number($('#recContext').value),concurrency=Number($('#recConcurrency').value),task=$('#recTask').value,budget=Number($('#recBudget').value);
 const weight=size*bits/8,kv=Math.max(1,size*.012*(context/1024)*concurrency),overhead=task==='training'?Math.max(8,size*.35):task==='finetune'?Math.max(6,size*.18):Math.max(4,size*.08),need=weight+kv+overhead;
 const specs=(s.specs?.gpus||[]).map(g=>({g,mem:Number(g.memoryGB),offer:s.offers.filter(o=>new RegExp(g.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i').test(o.gpu)&&Number(o.memory)>=Number(g.memoryGB)*.85).sort((a,b)=>a.hourly-b.hourly)[0]})).filter(x=>x.mem>=need&&x.offer&&(budget<=0||x.offer.hourly<=budget)).sort((a,b)=>(a.offer.hourly-b.offer.hourly)||(a.mem-b.mem)).slice(0,8);
 $('#recSummary').textContent=`估算至少 ${need.toFixed(1)} GB · 权重 ${weight.toFixed(1)} + KV/运行时 ${ (need-weight).toFixed(1)} GB`;
 $('#recResults').innerHTML=specs.length?specs.map(x=>`<article class="card"><span class="badge">${x.mem>=need*1.5?'余量充足':'刚好满足'}</span><h3>${e(x.g.name)}</h3><p>显存 ${x.mem} GB · 最低参考价 ${money(x.offer.hourly)}/卡时 · ${e(x.offer.provider)}</p><p>${e(x.g.summary||'规格资料')}</p><a href="calculator.html?offer=${encodeURIComponent(x.offer.id)}">带入费用计算器 →</a></article>`).join(''):'<p class="empty">当前报价中没有同时满足显存和预算的型号。可提高预算、降低量化精度或减少并发。</p>';
}
function renderInventory(s){
 if(!$('#invResults'))return;
 const query=$('#invQuery').value.toLowerCase(),memory=Number($('#invMemory').value),budget=Number($('#invBudget').value),provider=$('#invProvider').value.toLowerCase();
 const rows=s.offers.filter(o=>(!query||o.gpu.toLowerCase().includes(query))&&(!memory||Number(o.memory)>=memory)&&(!budget||Number(o.hourly)<=budget)&&(!provider||o.provider.toLowerCase().includes(provider))).filter(o=>o.inventoryKind||o.stock>0||['available','scarce'].includes(o.availability)).sort((a,b)=>(a.inventoryKind==='official-api-live'?0:1)-(b.inventoryKind==='official-api-live'?0:1)||a.hourly-b.hourly);
 $('#invCount').textContent=`${rows.length} 条库存信号 · ${rows.filter(o=>o.inventoryKind==='official-api-live').length} 条官方实时`;
 $('#invResults').innerHTML=rows.length?rows.map(o=>`<article class="card"><span class="badge ${o.inventoryKind==='official-api-live'?'good':'warn'}">${o.inventoryKind==='official-api-live'?'官方实时 API':'来源报告可用'}</span><h3>${e(o.gpu)} · ${e(o.provider)}</h3><p>${money(o.hourly)}/卡时 · ${show(o.memory)} GB · ${e(o.location||o.region||'地区未披露')}</p><p>${e(o.reason||o.notes||'库存状态来自来源快照，需下单前复核。')}</p>${link(o.providerUrl||o.sourceUrl,'打开供应商')}</article>`).join(''):'<p class="empty">没有找到可验证库存。当前快照中没有把报价当作库存。</p>';
}
function renderLibrary(s,kind){
 const prefix=kind==='links'?'tool':'command',container=$('#'+prefix+'Cards');if(!container)return;
 const all=s.toolbox?.[kind]||[],query=$('#'+prefix+'Query').value.toLowerCase(),select=$('#'+prefix+'Category');
 const old=select.value;select.innerHTML='<option value="all">全部分类</option>'+[...new Set(all.map(x=>x.category))].sort().map(c=>`<option>${e(c)}</option>`).join('');if([...select.options].some(o=>o.value===old))select.value=old;
 const rows=all.filter(x=>(select.value==='all'||x.category===select.value)&&[x.title,x.description,x.command,x.notes,...(x.tags||[])].join(' ').toLowerCase().includes(query));
 $('#'+prefix+'Count').textContent=`匹配 ${rows.length} / ${all.length} 项`;
 container.innerHTML=(kind==='links'?toolCards(rows):commandCards(rows))||'<p class="empty">没有匹配项，试试其他关键词。</p>';
}
export function renderUtilities(s){renderPicker(s);renderLibrary(s,'links');renderLibrary(s,'commands');renderRecommendation(s);renderInventory(s);if($('#coverageAudit')&&s.audit)$('#coverageAudit').innerHTML=coveragePanel(s.audit);}
async function copy(text,status){try{await navigator.clipboard.writeText(text);status.textContent='已复制，请核对目标服务器与参数后使用。';}catch{status.textContent='浏览器未允许复制，请选中页面文字手动复制。';}}
export function bindUtilities(s){
 for(const prefix of ['tool','command'])for(const suffix of ['Query','Category'])$('#'+prefix+suffix)?.addEventListener('input',()=>renderLibrary(s,prefix==='tool'?'links':'commands'));
 $('#cleanupFilter')?.addEventListener('click',()=>{$('#commandQuery').value='';$('#commandCategory').value='编辑器维护';renderLibrary(s,'commands');});
 for(const id of ['invQuery','invMemory','invBudget','invProvider'])$('#'+id)?.addEventListener('input',()=>renderInventory(s));
 $('#invRefresh')?.addEventListener('click',()=>{renderInventory(s);$('#invStatus').textContent='已刷新当前快照；官方实时库存仍需对应 API 或控制台确认。';});
 $('#invAlert')?.addEventListener('click',()=>{localStorage.setItem('computelens-inventory-alert',JSON.stringify({gpu:$('#invQuery').value,memory:$('#invMemory').value,budget:$('#invBudget').value,provider:$('#invProvider').value,savedAt:new Date().toISOString()}));if('Notification' in window&&Notification.permission==='default')Notification.requestPermission();$('#invStatus').textContent='提醒条件已保存在当前浏览器；打开页面刷新时检查。';});
 $('#recommendForm')?.addEventListener('submit',event=>{event.preventDefault();renderRecommendation(s);});
 document.addEventListener('click',async event=>{const button=event.target.closest('[data-copy-command]'),id=button?.dataset.copyCommand;if(!id)return;const command=s.toolbox?.commands?.find(x=>x.id===id);if(command){await copy(command.command,$('#notice')||$('#commandStatus'));button.textContent='已处理复制请求';setTimeout(()=>{button.textContent='复制命令';if($('#notice'))$('#notice').textContent='';},3000);}});
 if(!$('#rentalForm'))return;
 const url=new URLSearchParams(location.search);if(url.has('calcMode'))$('#calcMode').value=url.get('calcMode');quoteId=url.get('offer')||'';automaticRate=Boolean(quoteId);renderPicker(s);setQuote(s,true);
 if(!selected(s)&&$('#calcMode').value==='monthly'&&!url.has('calcRate'))$('#calcRate').value='';
 for(const id of Object.values(fields))if(url.has(id))$('#'+id).value=url.get(id);
 if(url.has('calcRate'))automaticRate=false;
 const q=selected(s);if(q)$('#calcMinCards').value=q.minGpuCount||1;
 renderCalculation(s);
 $('#calcQuery').addEventListener('input',()=>renderPicker(s));
 $('#calcOffer').addEventListener('change',()=>{quoteId=$('#calcOffer').value;automaticRate=Boolean(quoteId);setQuote(s,true);});
 $('#rentalForm').addEventListener('submit',e=>e.preventDefault());
 $('#rentalForm').addEventListener('input',event=>{if(event.target.id==='calcRate')automaticRate=false;if(event.target.id==='calcMode'){automaticRate=Boolean(selected(s));if(automaticRate)setQuote(s);else{$('#calcRate').value='';renderCalculation(s);}}else renderCalculation(s);});
 $('#calcReset').addEventListener('click',()=>{$('#rentalForm').reset();quoteId='';automaticRate=false;$('#calcQuery').value='';history.replaceState(null,'','calculator.html');renderPicker(s);});
 $('#calcShare').addEventListener('click',()=>{const u=new URL('calculator.html',location.href);for(const id of Object.values(fields))u.searchParams.set(id,$('#'+id).value);if(quoteId)u.searchParams.set('offer',quoteId);copy(u.href,$('#calcStatus'));});
 $('#calcExport').addEventListener('click',()=>{if(!result||result.errors.length)return;const blob=new Blob([JSON.stringify({title:'算力洞察平台费用估算',generatedAt:new Date().toISOString(),input:values(),result,source:selected(s)||null,notes:'预算估算非订单报价；额外费用为用户输入。'},null,2)],{type:'application/json;charset=utf-8'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='computelens-cost-plan.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
}
