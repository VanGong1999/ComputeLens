import {number} from './decision.mjs';
export const isDomestic = o => /中国|国内/.test(o.region || '');
export const quoteValid = o => number(o.hourly)!==null && o.hourly>=0 && o.currency==='CNY' && o.priceBasis==='per-gpu-hour';
export function minima(offers,{region='all',priceType='all'}={}) {
  const map=new Map();
  for(const o of offers){
    if(!quoteValid(o)||(region!=='all'&&(region==='domestic')!==isDomestic(o))||(priceType!=='all'&&o.priceType!==priceType))continue;
    const old=map.get(o.gpu);if(!old||o.hourly<old.hourly)map.set(o.gpu,o);
  }
  return [...map.values()].sort((a,b)=>a.hourly-b.hourly||a.gpu.localeCompare(b.gpu));
}
export function findSpec(offer,specs){
  const matches=specs.filter(s=>(s.matchNames||[]).some(n=>n.toLowerCase()===offer.gpu.toLowerCase()));
  return matches.length===1?matches[0]:null;
}
export function valueRanking(offers,specs,{metric='fp16DenseTflops',region='all',priceType='all'}={}) {
  const chosen=new Map();
  for(const o of minima(offers,{region,priceType})){
    const spec=findSpec(o,specs),capacity=number(spec?.[metric]);
    if(!spec||capacity===null||capacity<=0)continue;
    const row={offer:o,spec,capacity,cost:o.hourly/capacity};
    if(!chosen.has(spec.id)||row.cost<chosen.get(spec.id).cost)chosen.set(spec.id,row);
  }
  return [...chosen.values()].sort((a,b)=>a.cost-b.cost||a.offer.hourly-b.offer.hourly);
}
export function appendHistory(history,catalog){
  const capturedAt=catalog.meta?.updatedAt;
  if(!Number.isFinite(Date.parse(capturedAt)))return history||{version:1,snapshots:[]};
  const quotes=catalog.offers.filter(quoteValid).map(o=>({id:o.id,gpu:o.gpu,provider:o.provider,region:o.region,priceType:o.priceType,hourly:o.hourly,sourceUpdatedAt:o.updatedAt,source:o.source,sourceKind:o.sourceKind,originalHourly:o.originalHourly,originalCurrency:o.originalCurrency}));
  if(!quotes.length)return history||{version:1,snapshots:[]};
  const snapshots=(history?.snapshots||[]).filter(s=>s.capturedAt.slice(0,13)!==capturedAt.slice(0,13));
  snapshots.push({capturedAt,quotes});snapshots.sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt));
  return {version:1,methodology:'每小时保留最后一次实际采集的报价快照，最多48小时。采集时刻不是供应商报价时刻；最低值变化可能来自报价集合变化。',snapshots:snapshots.slice(-48)};
}
export function priceChanges(history){
  const snapshots=history?.snapshots||[];if(snapshots.length<2)return [];
  const key=o=>JSON.stringify([o.source,o.provider,o.gpu,o.region,o.priceType]);
  const group=rows=>{const map=new Map();for(const o of rows){const k=key(o);map.set(k,[...(map.get(k)||[]),o]);}return map;};
  const before=group(snapshots.at(-2).quotes),after=group(snapshots.at(-1).quotes);
  // Some upstream IDs contain row ordinals. Ambiguous groups cannot establish
  // persistent quote identity when rows reorder, so they never produce deltas.
  return [...after].flatMap(([k,rows])=>{const prior=before.get(k);if(rows.length!==1||prior?.length!==1)return [];const o=rows[0],p=prior[0];if(Number.isFinite(o.originalHourly)&&o.originalHourly===p.originalHourly&&o.originalCurrency===p.originalCurrency)return [];return p.id===o.id&&p.hourly>0&&p.hourly!==o.hourly?[{...o,previous:p.hourly,delta:o.hourly-p.hourly,percent:(o.hourly-p.hourly)/p.hourly*100}]:[];}).sort((a,b)=>a.percent-b.percent);
}
