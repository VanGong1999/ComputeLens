import { readFile, writeFile } from 'node:fs/promises';
import { runIngestion, fetchResource } from '../src/ingestion.mjs';
import { appendHistory } from '../src/market.mjs';
import {collectDirect,applyDirectPricing,parseExchangeRates,FX_URL,fetchOfficialResource} from '../src/direct-pricing.mjs';
import * as domestic from '../src/direct-domestic.mjs';
import * as international from '../src/direct-international.mjs';
import {DOMESTIC_EXTRA_ADAPTERS,DOMESTIC_EXTRA_BLOCKERS} from '../src/direct-domestic-extra.mjs';
import {INTERNATIONAL_EXTRA_ADAPTERS,INTERNATIONAL_EXTRA_BLOCKERS} from '../src/direct-international-extra.mjs';
import {buildCoverageAudit} from '../src/coverage-audit.mjs';
import {readPlatformPlan} from '../src/platform-plan.mjs';
import {CFGPU_ADAPTERS} from '../src/direct-cfgpu.mjs';

const catalogPath = new URL('../data/catalog.json', import.meta.url);
const platformsPath = new URL('../data/platforms.json', import.meta.url);
const [previous, registry, plan, knowledge] = await Promise.all([
  readFile(catalogPath, 'utf8').then(JSON.parse),
  readFile(platformsPath, 'utf8').then(JSON.parse),
  readPlatformPlan(),
  readFile(new URL('../data/knowledge.json', import.meta.url), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return {}; throw error; })
]);
function positiveInteger(value, fallback, maximum) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > maximum) throw new Error(`Expected integer from 1 to ${maximum}, got ${value}`);
  return parsed;
}
const concurrency=positiveInteger(process.env.INGEST_CONCURRENCY,6,12);
const timeoutMs=positiveInteger(process.env.INGEST_TIMEOUT_MS,10000,60000);
const now=new Date().toISOString();
let fx=null;
const officialTask=(async()=>{
  try{
    const response=await fetchResource(FX_URL,{timeoutMs});
    if(response.status!=='online')throw Error(response.status);
    fx={...parseExchangeRates(JSON.parse(response.text),now),checkedAt:response.checkedAt,status:'current'};
  }catch(error){
    const saved=previous.meta?.exchangeRates;
    if(saved?.sourceUrl===FX_URL&&Number.isFinite(Date.parse(saved.date))&&Date.parse(now)-Date.parse(saved.date)<=7*86400000&&Date.parse(now)>=Date.parse(saved.date)&&['CNY','USD','EUR'].every(c=>typeof saved.rates?.[c]==='number'&&saved.rates[c]>0&&Number.isFinite(saved.rates[c])))fx={...saved,status:'cached',error:error.message};
    console.warn('Exchange rate refresh failed; '+(fx?'using dated cached reference':'foreign-currency official quotes cannot enter CNY ranking'));
  }
  const result=await collectDirect({adapters:[...domestic.DOMESTIC_ADAPTERS,...international.INTERNATIONAL_ADAPTERS,...DOMESTIC_EXTRA_ADAPTERS,...INTERNATIONAL_EXTRA_ADAPTERS,...CFGPU_ADAPTERS],platforms:registry,fx:fx??{},concurrency,now,get:(url,options)=>fetchOfficialResource(url,{...options,timeoutMs}),onProgress:console.log});
  result.health.push(...[...(domestic.DOMESTIC_BLOCKERS??[]),...(international.INTERNATIONAL_BLOCKERS??[]),...DOMESTIC_EXTRA_BLOCKERS,...INTERNATIONAL_EXTRA_BLOCKERS].map(b=>({...b,name:b.provider,stage:'official-price',parsedOfferCount:0,checkedAt:b.checkedAt??null})));
  return result;
})();
const aggregateTask=runIngestion({
  previous, registry, plan, knowledge,
  concurrency,timeoutMs,
  onProgress: console.log
});
const [aggregateResult,directResult]=await Promise.all([aggregateTask,officialTask]);
const {catalog,platforms}=applyDirectPricing(aggregateResult,directResult,previous,fx);
// Serialize both before touching either file; no partial JSON is ever constructed.
const catalogJson = `${JSON.stringify(catalog, null, 2)}\n`;
const platformsJson = `${JSON.stringify(platforms, null, 2)}\n`;
await writeFile(platformsPath, platformsJson);
await writeFile(catalogPath, catalogJson);
await writeFile(new URL('../data/coverage-audit.json',import.meta.url),JSON.stringify(buildCoverageAudit({catalog,platforms,plan}),null,2)+'\n');
const historyPath=new URL('../data/history.json',import.meta.url);
const history=await readFile(historyPath,'utf8').then(JSON.parse).catch(error=>{if(error.code==='ENOENT')return {version:1,snapshots:[]};throw error;});
await writeFile(historyPath,JSON.stringify(appendHistory(history,catalog))+'\n');
console.log(JSON.stringify({ updatedAt: catalog.meta.updatedAt, ...catalog.meta.coverage, rssItems: catalog.meta.rssItems.length, errors: catalog.meta.errors.length }, null, 2));
const priceSources = catalog.meta.sourceHealth.filter(h => h.url === 'https://rentgpu.link/api/prices' || ['directory-detail','official-price'].includes(h.stage) && h.parsedOfferCount > 0);
if (!priceSources.some(h => h.status === 'online')) {
  console.error('No current price source succeeded; only attributed historical records, if any, were retained as stale.');
  process.exitCode = 1;
}
