import { readFile, writeFile } from 'node:fs/promises';

const catalogPath = new URL('../data/catalog.json', import.meta.url);
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const now = new Date().toISOString();
const sources = [
  { name: 'GPU算力雷达', url: 'https://rentgpu.link/china', type: 'html' },
  { name: 'GPU价网', url: 'https://gpuprice.cn/', type: 'html' },
  { name: 'ModelScope', url: 'https://modelscope.cn/', type: 'html' },
  { name: 'Gitee AI', url: 'https://ai.gitee.com/', type: 'html' }
];

async function probe(source) {
  try {
    const response = await fetch(source.url, { headers: { 'user-agent': 'JYGPU-Infra-Radar/1.0 (open data aggregator)' }, signal: AbortSignal.timeout(8000) });
    return { ...source, status: response.ok ? 'online' : `http-${response.status}` };
  } catch (error) {
    return { ...source, status: 'unreachable', error: error.name };
  }
}

const health = await Promise.all(sources.map(probe));
catalog.meta = { ...catalog.meta, updatedAt: now, sourceCount: sources.length, status: 'daily-sync', sourceHealth: health };
catalog.offers = catalog.offers.map((offer) => ({ ...offer, updatedAt: now }));
await writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Updated catalog timestamp: ${now}`);
console.log(health.map((item) => `${item.name}: ${item.status}`).join('\n'));
