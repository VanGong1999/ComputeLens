import { readFile, writeFile } from 'node:fs/promises';
import { runIngestion } from '../src/ingestion.mjs';
import { appendHistory } from '../src/market.mjs';

const catalogPath = new URL('../data/catalog.json', import.meta.url);
const platformsPath = new URL('../data/platforms.json', import.meta.url);
const planPath = new URL('../plan.md', import.meta.url);
const [previous, registry, plan, knowledge] = await Promise.all([
  readFile(catalogPath, 'utf8').then(JSON.parse),
  readFile(platformsPath, 'utf8').then(JSON.parse),
  readFile(planPath, 'utf8'),
  readFile(new URL('../data/knowledge.json', import.meta.url), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return {}; throw error; })
]);
function positiveInteger(value, fallback, maximum) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > maximum) throw new Error(`Expected integer from 1 to ${maximum}, got ${value}`);
  return parsed;
}
const { catalog, platforms } = await runIngestion({
  previous, registry, plan, knowledge,
  concurrency: positiveInteger(process.env.INGEST_CONCURRENCY, 6, 12),
  timeoutMs: positiveInteger(process.env.INGEST_TIMEOUT_MS, 10000, 60000),
  onProgress: console.log
});
// Serialize both before touching either file; no partial JSON is ever constructed.
const catalogJson = `${JSON.stringify(catalog, null, 2)}\n`;
const platformsJson = `${JSON.stringify(platforms, null, 2)}\n`;
await writeFile(platformsPath, platformsJson);
await writeFile(catalogPath, catalogJson);
const historyPath=new URL('../data/history.json',import.meta.url);
const history=await readFile(historyPath,'utf8').then(JSON.parse).catch(error=>{if(error.code==='ENOENT')return {version:1,snapshots:[]};throw error;});
await writeFile(historyPath,JSON.stringify(appendHistory(history,catalog))+'\n');
console.log(JSON.stringify({ updatedAt: catalog.meta.updatedAt, ...catalog.meta.coverage, rssItems: catalog.meta.rssItems.length, errors: catalog.meta.errors.length }, null, 2));
const priceSources = catalog.meta.sourceHealth.filter(h => h.url === 'https://rentgpu.link/api/prices' || h.stage === 'directory-detail' && h.parsedOfferCount > 0);
if (!priceSources.some(h => h.status === 'online')) {
  console.error('No current price source succeeded; only attributed historical records, if any, were retained as stale.');
  process.exitCode = 1;
}
