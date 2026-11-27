import { readFile, writeFile } from 'node:fs/promises';
import { mergeOffers, parseRentGpuChina, parseRssItems } from '../src/source-parser.mjs';

const catalogPath = new URL('../data/catalog.json', import.meta.url);
const platformsPath = new URL('../data/platforms.json', import.meta.url);
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const platforms = JSON.parse(await readFile(platformsPath, 'utf8'));
const now = new Date().toISOString();
const sources = [{ name: 'GPU算力雷达', url: 'https://rentgpu.link/china', type: 'html' }, { name: 'GPU算力雷达 RSS', url: 'https://rentgpu.link/feed.xml', type: 'rss' }, { name: 'GPU价网', url: 'https://gpuprice.cn/', type: 'html' }, ...platforms.map(({ name, url, type, priority, region }) => ({ name, url, type: type ?? 'platform', priority, region }))];

async function probe(source) {
  try {
    const response = await fetch(source.url, { headers: { 'user-agent': 'Compute-Insight-Platform/1.0 (open data aggregator)' }, signal: AbortSignal.timeout(8000) });
    return { ...source, status: response.ok ? 'online' : `http-${response.status}` };
  } catch (error) {
    return { ...source, status: 'unreachable', error: error.name };
  }
}

async function fetchText(url) {
  const response = await fetch(url, { headers: { 'user-agent': 'Compute-Insight-Platform/1.1 (+https://github.com/)' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

const [health, rentgpuHtml, rssXml] = await Promise.all([
  Promise.all(sources.map(probe)),
  fetchText('https://rentgpu.link/china').catch(() => ''),
  fetchText('https://rentgpu.link/feed.xml').catch(() => '')
]);

const live = rentgpuHtml ? parseRentGpuChina(rentgpuHtml, 'https://rentgpu.link/china').offers : [];
const rssItems = rssXml ? parseRssItems(rssXml).slice(0, 20) : [];
const knownKeys = new Set(catalog.offers.map((offer) => `${offer.provider}::${offer.gpu}`));
const registryByName = new Map(platforms.map((platform) => [platform.name, platform]));
const cleanSeedOffers = catalog.offers.filter((offer) => !(offer.source === 'rentgpu.link live' && (offer.gpu === '未知型号' || /^(RTX|A\d|H\d|L\d|V100|T4|MTT|昇腾|海光|昆仑芯)/.test(offer.provider))));
const cleanKnownKeys = new Set(cleanSeedOffers.map((offer) => `${offer.provider}::${offer.gpu}`));
const newOffers = live.filter((offer) => !cleanKnownKeys.has(`${offer.provider}::${offer.gpu}`)).map((offer, index) => {
  const platform = registryByName.get(offer.provider);
  const isAscend = /昇腾|Ascend|910B|910C/.test(offer.gpu);
  return {
    id: `live-${offer.provider}-${offer.gpu}-${index}`.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'), provider: offer.provider, region: platform?.region === '海外' ? '美国' : '中国大陆', gpu: offer.gpu, memory: Number(offer.gpu.match(/(\d+)\s*GB/i)?.[1] ?? 0), gpuCount: 1, hourly: offer.hourly, monthly: 0, stock: offer.stock, chip: isAscend ? 'ascend' : 'nvidia', priority: platform?.priority ?? 'P1', tags: ['实时抓取', ...(offer.status === 'reference' ? ['待核实'] : [])], framework: isAscend ? ['CANN', 'PyTorch'] : ['CUDA', 'PyTorch'], interconnect: '—', location: '以平台页面为准', source: 'rentgpu.link live', sourceUrl: offer.sourceUrl, updatedAt: now
  };
});
catalog.offers = mergeOffers(cleanSeedOffers, live).concat(newOffers).map((offer) => ({ ...offer, updatedAt: now }));
catalog.meta = { ...catalog.meta, updatedAt: now, sourceCount: platforms.length + 3, liveOfferCount: live.length, rssItemCount: rssItems.length, platformCount: platforms.length, status: live.length ? 'daily-sync-live' : 'daily-sync-seed', sourceHealth: health, rssItems };
await writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Updated catalog timestamp: ${now}`);
console.log(`Parsed ${live.length} live offers and ${rssItems.length} RSS items across ${platforms.length} tracked platforms.`);
console.log(health.map((item) => `${item.name}: ${item.status}`).join('\n'));
