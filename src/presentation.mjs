import {safeUrl,number} from './decision.mjs';
export const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const show=v=>v==null||v===''?'未披露':e(Array.isArray(v)?v.join(' · '):v);
export const money=v=>number(v)===null?'未披露':'¥'+Number(v).toFixed(2);
export const date=v=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'时间未披露';
export const link=(u,label)=>safeUrl(u)?`<a href="${e(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`:'<span class="hint">链接未核实</span>';
export const typeName=t=>({ondemand:'按量',spot:'竞价 / 可抢占',night:'夜间',monthly:'包月'}[t]||t||'计费待核实');
export function snapshotCard(o){return `<article class="offer"><div class="offer-head"><div><h3>${e(o.gpu)}</h3><span class="provider">${e(o.provider)}</span></div><div class="price">${money(o.hourly)}<small> / 卡时</small></div></div><div class="offer-spec"><span class="badge">${show(o.memory)} GB</span><span class="badge">${typeName(o.priceType)}</span><span class="badge">${show(o.region)}</span><span class="badge warn">参考报价</span></div><p class="notes">${e(o.notes)}</p><span class="date">来源 ${e(o.source)} · ${date(o.updatedAt)}</span><div class="offer-actions">${link(o.providerUrl||o.sourceUrl,'平台官网')} ${link(o.sourceUrl,'报价依据')}</div></article>`;}
export const sources=items=>(items||[]).map(s=>link(s.url,s.title)).join(' · ');
