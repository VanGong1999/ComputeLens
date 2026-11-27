import {safeUrl,number,sourceKindOf} from './decision.mjs';
export const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const show=v=>v==null||v===''?'未披露':e(Array.isArray(v)?v.join(' · '):v);
export const money=v=>number(v)===null?'未披露':'¥'+Number(v).toFixed(2);
export const date=v=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'时间未披露';
export const link=(u,label)=>safeUrl(u)?`<a href="${e(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`:'<span class="hint">链接未核实</span>';
export const typeName=t=>({ondemand:'按量',spot:'竞价 / 可抢占',night:'夜间',monthly:'包月'}[t]||t||'计费待核实');
export function sourceCoverage(offers){
 const direct=offers.filter(o=>sourceKindOf(o)!=='aggregate'&&o.status!=='stale');
 return {officialOffers:direct.length,aggregateOffers:offers.filter(o=>sourceKindOf(o)==='aggregate').length,directProviders:new Set(direct.map(o=>o.provider).filter(Boolean)).size,staleOfficialOffers:offers.filter(o=>sourceKindOf(o)!=='aggregate'&&o.status==='stale').length};
}
export const sourceLabel=o=>({'official-api':'官方接口直采','official-page':'官方页面直采',aggregate:'聚合补缺'})[sourceKindOf(o)];
export function sourceBadge(o){
 const historical=sourceKindOf(o)!=='aggregate'&&o.status==='stale';
 return `<span class="badge${sourceKindOf(o)==='aggregate'||historical?' warn':''}">${sourceLabel(o)}${historical?' · 历史直采（本轮未更新）':''}</span>`;
}
export const originalTimeLabel=o=>sourceKindOf(o)==='aggregate'?'上游原始报价时间':'官方报价观测时间';
export function bundleBadge(o){
 const minimum=number(o.minGpuCount);
 return minimum>1&&Number.isInteger(minimum)?`<span class="badge warn">${minimum}卡整机起租</span>`:'';
}
export function originalPricing(o){
 const price=number(o.originalHourly),currency=['USD','CNY','EUR'].includes(o.originalCurrency)?o.originalCurrency:null;
 if(price===null||price<0||!currency)return '原币报价未披露；折算依据未披露';
 const original=`原币报价：${price} ${currency}/卡时`;
 if(currency==='CNY')return original+'；无需汇率折算';
 const rate=number(o.exchangeRate);
 return original+(rate!==null&&rate>0?`；折算汇率：1 ${currency} ≈ ${Number(rate.toFixed(6))} CNY`:'；折算汇率未披露')+`；汇率日期：${o.exchangeRateDate||'未披露'}`;
}
export function sourceRows(o){
 const rows=[['采集方式',sourceBadge(o)],['报价来源',show(o.source)],['本站采集时间',e(date(o.collectedAt))],[originalTimeLabel(o),e(date(o.updatedAt))],['原币与折算',e(originalPricing(o))]];
 if(sourceKindOf(o)==='aggregate')rows.push(['聚合补缺原因',show(o.fallbackReason||(!o.sourceKind?'旧记录未提供补缺原因':'未披露'))]);
 if(sourceKindOf(o)!=='aggregate'&&o.status==='stale')rows.push(['历史直采保留原因',show(o.fallbackReason)]);
 if(o.officialStatus!=null&&o.officialStatus!=='')rows.push(['官方采集状态',show(o.officialStatus)]);
 return rows;
}
export function sourceSummary(o){
 const rows=sourceRows(o);
 return `<div class="offer-spec">${sourceBadge(o)}${bundleBadge(o)}<span class="badge">${show(o.source)}</span></div>`+
 rows.filter(([label])=>['本站采集时间',originalTimeLabel(o)].includes(label)).map(([label,value])=>`<span class="date">${label}：${value}</span>`).join('')+
 `<p class="hint">${e(originalPricing(o))}</p>`+
 rows.filter(([label])=>['聚合补缺原因','历史直采保留原因','官方采集状态'].includes(label)).map(([label,value])=>`<p class="hint">${label}：${value}</p>`).join('');
}
export function quoteLinks(o,officialUrl=o.providerUrl){
 return `${link(officialUrl,'平台官网')} ${link(o.sourceUrl,'报价来源')}`;
}
export function platformPricingStatus(p){
 const s=p.pricingStatus||{};
 const count=v=>number(v)!==null&&Number.isInteger(number(v))&&number(v)>=0?show(v):'未披露';
 return `<dl><dt>官方直采报价</dt><dd>${count(s.officialOffers)}</dd><dt>聚合补缺报价</dt><dd>${count(s.aggregateOffers)}</dd><dt>报价采集状态</dt><dd>${show(s.status)}</dd><dt>报价检查时间</dt><dd>${e(date(s.checkedAt))}</dd><dt>状态原因</dt><dd>${show(s.reason)}</dd></dl>`;
}
export function platformCard(p){
 return `<article class="card"><h3>${e(p.name)} <span class="badge">${show(p.region)}</span></h3><p>${e(p.description||'公开介绍待补充；价格与库存以官方控制台为准。')}</p><div class="links">${link(p.url,'官网')}${p.pricingUrl?' '+link(p.pricingUrl,'价格'):''}${p.promoUrl?' '+link(p.promoUrl,'活动'):''}${p.rssUrl?' '+link(p.rssUrl,'RSS'):''}</div><span class="url">${show(p.url)}</span><p>访问状态：${show(p.status)} · ${e(date(p.checkedAt))}</p>${platformPricingStatus(p)}</article>`;
}
export function snapshotCard(o){return `<article class="offer"><div class="offer-head"><div><h3>${e(o.gpu)}</h3><span class="provider">${e(o.provider)}</span></div><div class="price">${money(o.hourly)}<small> / 卡时</small></div></div><div class="offer-spec"><span class="badge">${show(o.memory)} GB</span><span class="badge">${e(typeName(o.priceType))}</span><span class="badge">${show(o.region)}</span><span class="badge warn">参考报价</span></div><p class="notes">${e(o.notes)}</p>${sourceSummary(o)}<div class="offer-actions">${quoteLinks(o)}</div></article>`;}
export const sources=items=>(items||[]).map(s=>link(s.url,s.title)).join(' · ');
