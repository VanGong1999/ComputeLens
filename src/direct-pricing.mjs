import {createHash} from 'node:crypto';
import {fetchResource,mapLimit,safeUrl,chipOf} from './ingestion.mjs';

export const FX_URL='https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,CNY';
export async function fetchOfficialResource(url,options={}){
 const attempts=[];
 for(let index=0;index<2;index++){
   const response=await fetchResource(url,options),{text,...health}=response;
   attempts.push(health);
   if(index===1||!['timeout','unreachable','http-429','http-500','http-502','http-503','http-504'].includes(response.status))return {...response,attempts};
   await new Promise(resolve=>setTimeout(resolve,250));
 }
}
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const hash=v=>createHash('sha256').update(v).digest('hex').slice(0,20);
const key=v=>String(v??'').toLowerCase().replace(/[\s®™（）()_-]/g,'');
const gpuKey=o=>key(o.gpu).replace(/^(nvidia|amd)/,'').replace(new RegExp(`${Number(o.memory)||'NO_MEMORY'}gb$`),'');
// Existing feeds describe provider origin in region, not an instance datacenter.
// Only these coarse labels are aliases. Explicit region/location codes stay exact.
const regionKey=v=>['国内','中国','中国大陆','大陆'].includes(v)?'domestic':['海外','北美','欧洲','美国','芬兰','国际','全球'].includes(v)?'overseas':key(v);
const bundle=o=>o.minGpuCount??(o.gpuCount>1?o.gpuCount:1);
const compatible=(a,b)=>['variant','cpu','ram','disk','interconnect'].every(k=>a[k]==null||b[k]==null||a[k]===b[k]);
const same=(a,b)=>key(a.provider)===key(b.provider)&&gpuKey(a)===gpuKey(b)&&
 (a.memory??null)===(b.memory??null)&&(a.priceType??null)===(b.priceType??null)&&regionKey(a.region)===regionKey(b.region)&&key(a.location)===key(b.location)&&bundle(a)===bundle(b)&&compatible(a,b);
export function parseExchangeRates(payload,now=new Date().toISOString()){
 if(payload?.base!=='EUR'||!finite(payload.rates?.CNY)||payload.rates.CNY<=0||!finite(payload.rates?.USD)||payload.rates.USD<=0)throw Error('无效汇率响应');
 const age=Date.parse(now)-Date.parse(payload.date);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(payload.date??'')||!Number.isFinite(age)||age< -86400000||age>7*86400000)throw Error('汇率日期超出有效范围');
 return {date:payload.date,rates:{CNY:1,EUR:payload.rates.CNY,USD:payload.rates.CNY/payload.rates.USD},sourceUrl:FX_URL};
}
export function normalizeDirect(raw,adapter,platform={},collectedAt,fx={}){
 if(!raw.gpu||!finite(raw.hourly)||raw.hourly<0)throw Error('无效官方价格或卡型');
 if(raw.gpuCount!=null&&(!Number.isInteger(raw.gpuCount)||raw.gpuCount<1))throw Error('无效实例GPU数量');
 if(raw.priceBasis!=='per-gpu-hour')throw Error('官方报价单位尚未核验');
 if(!['ondemand','spot','night','monthly'].includes(raw.priceType))throw Error('官方计费类型尚未核验');
 const rate=raw.currency==='CNY'?1:fx.rates?.[raw.currency];
 if(!finite(rate)||rate<=0)throw Error('缺少有效汇率');
 const region=raw.region??platform.region??'海外';
 const sourceUrl=safeUrl(raw.sourceUrl??adapter.url);
 if(!sourceUrl||!['official-page','official-api'].includes(adapter.kind))throw Error('无效官方来源');
 // Identity excludes price and array order, preserving history across refreshes.
 const identity=[adapter.id,raw.gpu,raw.memory??null,raw.gpuCount??null,raw.priceType,region,raw.location??null,raw.variant??null,raw.cpu??null,raw.ram??null,raw.disk??null,raw.interconnect??null];
 return {id:'official-'+hash(JSON.stringify(identity)),adapterId:adapter.id,provider:adapter.provider,providerUrl:platform.url??adapter.providerUrl??new URL(adapter.url).origin,
   region,gpu:raw.gpu,memory:raw.memory??null,gpuCount:raw.gpuCount??null,minGpuCount:raw.gpuCount>1?raw.gpuCount:1,cpu:raw.cpu??null,ram:raw.ram??null,disk:raw.disk??null,
   hourly:Number((raw.hourly*rate).toFixed(8)),monthly:null,currency:'CNY',priceBasis:'per-gpu-hour',priceType:raw.priceType,
   chip:chipOf(raw.gpu),priority:platform.priority??'P1',
   location:raw.location??null,interconnect:raw.interconnect??null,framework:null,stock:raw.stock??null,availability:raw.availability??null,
   sourceKind:adapter.kind,source:adapter.provider+' 官方'+(adapter.kind==='official-api'?'接口':'价格页'),sourceUrl,
   collectedAt,updatedAt:collectedAt,status:'observed',tags:['官方直采'],variant:raw.variant??null,priceNature:raw.priceNature??'list',sourcePublishedAt:raw.sourcePublishedAt??null,
   originalHourly:raw.hourly,originalCurrency:raw.currency,exchangeRate:rate,exchangeRateDate:raw.currency==='CNY'?null:fx.date,exchangeRateSource:raw.currency==='CNY'?null:fx.sourceUrl,
   notes:[raw.notes,'官方公开价格；采集时间为本站观察时间，库存与结算以官方控制台为准。',raw.currency==='CNY'?null:`原价 ${raw.hourly} ${raw.currency}/卡时；按 ${fx.date} 参考汇率 1 ${raw.currency} = ${rate} CNY 换算，未计支付换汇费用。`].filter(Boolean).join('；')};
}
export async function collectDirect({adapters,platforms=[],get=(url,options)=>fetchOfficialResource(url,options),fx={},concurrency=4,now=new Date().toISOString(),onProgress=()=>{}}){
 const results=await mapLimit(adapters,concurrency,async adapter=>{
   const observations=[];
   const trackedGet=async (url,options)=>{const result=await get(url,options);const {text,...observation}=result;observations.push(observation);return result;};
   const health={name:adapter.provider,adapter:adapter.id,url:adapter.url,stage:'official-price',sourceKind:adapter.kind,checkedAt:now,parsedOfferCount:0};
   try{
     let raw,collectedAt;
     if(adapter.collect){raw=await adapter.collect({get:trackedGet});collectedAt=observations.at(-1)?.checkedAt??now;}
     else {const response=await trackedGet(adapter.url);collectedAt=response.checkedAt;if(response.status!=='online')return {offers:[],health:{...health,...response,text:undefined,observations}};raw=await adapter.parse(response.text);}
     if(!Array.isArray(raw))throw Error('Expected official offer array');
     const platform=platforms.find(p=>key(p.name)===key(adapter.provider))??{};
     const rejected=[];
     const offers=raw.flatMap(r=>{try{return [normalizeDirect(r,adapter,platform,collectedAt,fx)];}catch(err){rejected.push({gpu:r?.gpu??null,error:err.message});return [];}});
     const dedup=rows=>[...new Map(rows.map(o=>[o.id,o])).values()];
     const references=dedup(offers.filter(o=>['typical','historical'].includes(o.priceNature)));
     const unique=dedup(offers.filter(o=>!['typical','historical'].includes(o.priceNature)));
     Object.assign(health,{checkedAt:collectedAt,status:unique.length?'online':references.length?'no-current-price':rejected.length?'invalid-data':'no-public-price',parsedOfferCount:unique.length,publishedReferenceCount:references.length,rejected,observations});
     if(references.length&&!unique.length)health.reason='官方仅公开典型价/历史参考表，未取得当前可购买报价';
     onProgress(`${adapter.provider}: ${unique.length} official prices (${health.status})`);
     return {offers:unique,references,health};
   }catch(err){return {offers:[],health:{...health,status:'parse-error',error:err.message,observations}};}
 });
 return {offers:results.flatMap(r=>r.offers),references:results.flatMap(r=>r.references??[]),health:results.map(r=>r.health)};
}
export function mergePrices(aggregates,direct,previousDirect=[],now=new Date().toISOString(),health=[]){
 const offers=[...direct];
 for(const o of aggregates){
   if(direct.some(d=>same(o,d)))continue;
   const checks=health.filter(h=>key(h.name)===key(o.provider));
   const hasDirect=direct.some(d=>key(d.provider)===key(o.provider));
   const reason=hasDirect?'该机型、地区或计费方式未取得匹配的官方直采报价':checks.length?`本轮官方报价未取得：${checks.map(h=>h.reason??h.error??h.status).join(' / ')}`:'尚未取得可核验的公开直采价格；保留聚合报价';
   offers.push({...o,sourceKind:'aggregate',fallbackReason:reason,collectedAt:o.collectedAt??null,tags:[...new Set([...(o.tags??[]),'聚合补缺'])]});
 }
 // A failed official source can retain its own old price only when no current
 // alternative covers that exact card/billing/region. Its time never advances.
 for(const old of previousDirect){
   if(!old.sourceKind?.startsWith('official-')||['typical','historical'].includes(old.priceNature)||offers.some(o=>same(o,old)))continue;
   // Successful refresh with a removed SKU is not a failure: do not resurrect it.
   const providerChecks=health.filter(h=>key(h.name)===key(old.provider));
   if(providerChecks.some(h=>h.status==='online'&&(old.adapterId?h.adapter===old.adapterId:providerChecks.length===1)))continue;
   offers.push({...old,status:'stale',fallbackReason:'本轮官方价格获取失败，保留历史直采值与原始采集时间'});
 }
 return offers;
}
export function applyDirectPricing(result,directResult,previous={},fx=null){
 const {catalog,platforms}=result;
 catalog.aggregateOffers=catalog.offers.map(o=>({...o,sourceKind:'aggregate'}));
 catalog.officialReferenceOffers=directResult.references??[];
 catalog.offers=mergePrices(catalog.aggregateOffers,directResult.offers,previous.offers??[],catalog.meta.updatedAt,directResult.health);
 for(const platform of platforms){
   const official=catalog.offers.filter(o=>o.provider===platform.name&&o.sourceKind?.startsWith('official-')&&o.status!=='stale');
   const fallback=catalog.offers.filter(o=>o.provider===platform.name&&o.sourceKind==='aggregate');
   const attempts=directResult.health.filter(h=>h.name===platform.name);
   platform.pricingStatus={officialOffers:official.length,aggregateOffers:fallback.length,status:official.length?'official':fallback.length?'aggregate-only':'no-price',checkedAt:attempts.at(-1)?.checkedAt??null,reason:official.length?null:fallback[0]?.fallbackReason??'暂无可核验报价'};
 }
 catalog.meta.pricePolicy='official-first-aggregate-fallback';
 catalog.meta.exchangeRates=fx;
 catalog.meta.sourceHealth.push(...directResult.health);
 catalog.meta.errors.push(...directResult.health.filter(h=>h.status!=='online').map(h=>({source:h.url,name:h.name,stage:'official-price',status:h.status,message:h.error??'未取得可解析公开报价'})));
 catalog.meta.coverage={...catalog.meta.coverage,offers:catalog.offers.length,providersWithOffers:new Set(catalog.offers.map(o=>o.provider)).size,
   officialOffers:catalog.offers.filter(o=>o.sourceKind?.startsWith('official-')&&o.status!=='stale').length,
   staleOfficialOffers:catalog.offers.filter(o=>o.sourceKind?.startsWith('official-')&&o.status==='stale').length,
   directProviders:new Set(directResult.offers.map(o=>o.provider)).size,officialAdapters:directResult.health.filter(h=>h.adapter).length,
   aggregateOffers:catalog.offers.filter(o=>o.sourceKind==='aggregate').length,
   rentgpuOffers:catalog.offers.filter(o=>o.source==='rentgpu.link').length,gpupriceOffers:catalog.offers.filter(o=>o.source==='gpuprice.cn (secondhand)').length};
 catalog.meta.limitations=['官方公开价格优先；需登录、密钥、访问失败或未解析到明确价格的条目使用聚合报价补缺，并标注原因。','直采为定时观察官方公开价格，不等于实时库存或最终结算价。','相同平台、卡型、显存、地区、计费类型以官方价替换聚合价；其他规格继续补缺。','外币按带日期的参考汇率换算，原币价格和汇率保留；汇率缺失时不伪造人民币价格。','未披露的配置、库存和报价时间保留为空；聚合源的抓取时间不冒充供应商更新时间。'];
 return result;
}
