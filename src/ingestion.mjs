import { createHash } from 'node:crypto';

export const SOURCES = {
  rent: 'https://rentgpu.link/api/prices',
  rentHome: 'https://rentgpu.link/',
  summary: 'https://gpuprice.cn/prices.json',
  gpuHome: 'https://gpuprice.cn/',
  directory: 'https://gpuprice.cn/platforms'
};
const AGGREGATORS = new Set(['rentgpu.link', 'gpuprice.cn']);
const str = value => typeof value === 'string' && value.trim() ? value.trim() : null;
const number = value => (typeof value === 'number' || (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()))) && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
const timestamp = value => str(value) && Number.isFinite(Date.parse(value)) ? value : null;
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 20);
function decode(value = '') {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[entity.toLowerCase()] ?? match;
  });
}
export function safeUrl(value, base) {
  if (!str(value) || value.trim().startsWith('#')) return null;
  try {
    const url = new URL(decode(value), base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function attrs(value) {
  return Object.fromEntries([...value.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4])]));
}
// Small non-executing HTML tree: nested spans must not shift the price/stock columns.
// No scripts, browser state, external entities, or remote dependencies are executed.
function htmlTree(html) {
  const root = { tag: 'root', attrs: {}, children: [] };
  const stack = [root];
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  for (const token of clean.match(/<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith('</')) {
      const tag = token.match(/^<\/\s*([\w:-]+)/)?.[1]?.toLowerCase();
      const index = stack.findLastIndex(n => n.tag === tag);
      if (index > 0) stack.length = index;
    } else if (/^<[a-z]/i.test(token)) {
      const tag = token.match(/^<([\w:-]+)/)[1].toLowerCase();
      const node = { tag, attrs: attrs(token.slice(tag.length + 1)), children: [] };
      stack.at(-1).children.push(node);
      if (!/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !token.endsWith('/>')) stack.push(node);
    } else if (!token.startsWith('<')) stack.at(-1).children.push(decode(token));
  }
  return root;
}
function all(node, predicate) {
  const result = [];
  function visit(n) { if (typeof n === 'string') return; if (predicate(n)) result.push(n); for (const c of n.children) visit(c); }
  visit(node); return result;
}
function textOf(node, exclude = () => false) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (exclude(node)) return '';
  return node.children.map(c => textOf(c, exclude)).join(' ').replace(/\s+/g, ' ').trim();
}
const hasClass = (node, name) => (node.attrs.class ?? '').split(/\s+/).includes(name);
function links(root, base) {
  return all(root, n => n.tag === 'a' || n.tag === 'link').map(n => ({ ...n, url: safeUrl(n.attrs.href, base), text: textOf(n) })).filter(n => n.url);
}
function jsonLd(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].flatMap(([,attributes,body]) => {
    if (attrs(attributes).type !== 'application/ld+json') return [];
    try { const parsed = JSON.parse(body); return Array.isArray(parsed) ? parsed : parsed['@graph'] ?? [parsed]; } catch { return []; }
  });
}
export function inspectHomepage(html, base) {
  const root = htmlTree(html), found = links(root, base);
  const metas = all(root, n => n.tag === 'meta');
  const choose = expression => found.filter(n => n.tag === 'a' && expression.test(`${n.text} ${new URL(n.url).pathname}`)).map(n => n.url);
  const pricing = choose(/pricing|prices?|计费|定价|价格/i);
  const promo = choose(/promo|deals?|discount|优惠|活动|福利|免费|free.?trial/i);
  const rss = found.filter(n => /application\/(rss|atom)\+xml/i.test(n.attrs.type ?? '') || /\bRSS\b|\bAtom\b|订阅源/i.test(n.text) || /\/(rss|feed|atom)(\.|\/|$)/i.test(new URL(n.url).pathname)).map(n => n.url);
  return {
    title: cleanMetadata(textOf(htmlTree(html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? '')), 1000),
    description: str(metas.find(n => n.attrs.name?.toLowerCase() === 'description')?.attrs.content ?? metas.find(n => n.attrs.property === 'og:description')?.attrs.content),
    pricingUrl: pricing[0] ?? null, promoUrl: promo[0] ?? null, rssUrl: rss[0] ?? null,
    discoveredLinks: { pricing: [...new Set(pricing)], promo: [...new Set(promo)], rss: [...new Set(rss)] }
  };
}
function cleanMetadata(value, maxLength = 2000) {
  const result = str(value);
  return result && result.length <= maxLength && !/\\(?:n|r|t){1}/.test(result) ? result : null;
}
export function chipOf(gpu) {
  if (/昇腾|升腾|ascend|910[bc]/i.test(gpu)) return 'ascend';
  if (/\b(?:RTX|GTX|Quadro|Tesla|[ABHLV]\d{2,3}|T4|P100|P40)\b/i.test(gpu)) return 'nvidia';
  if (/\bAMD\b|\bMI\d{3}/i.test(gpu)) return 'amd';
  if (/摩尔线程|\bMTT\b|沐曦|天垓|壁砺|海光|昆仑芯|燧原/i.test(gpu)) return 'domestic';
  return null;
}
function blankOffer() {
  return { id: null, provider: null, providerUrl: null, region: null, gpu: null, memory: null, gpuCount: null, cpu: null, ram: null, disk: null, gpuInterconnect: null, hourly: null, monthly: null, stock: null, availability: null, chip: null, priority: 'P1', tags: [], framework: null, interconnect: null, location: null, source: null, sourceUrl: null, updatedAt: null, status: 'unknown', notes: null, priceType: null, currency: 'CNY', priceBasis: 'per-gpu-hour' };
}
export function parseRentPrices(payload, platformBySlug = new Map()) {
  if (!payload || !Array.isArray(payload.offers) || !Array.isArray(payload.gpus) || !payload.meta) throw new Error('Invalid rentgpu schema: expected meta, gpus, offers');
  const errors = [], occurrences = new Map();
  const offers = payload.offers.flatMap((raw, index) => {
    const price = number(raw?.price_hour_cny);
    if (!str(raw?.platform) || !str(raw?.gpu_model) || price === null) {
      errors.push({ source: SOURCES.rent, stage: 'parse', message: `Rejected offer ${index}: missing platform/GPU or invalid price` }); return [];
    }
    const platform = platformBySlug.get(raw.platform);
    const key = `${raw.platform}|${raw.gpu_model}|${raw.price_type ?? ''}`;
    const ordinal = occurrences.get(key) ?? 0; occurrences.set(key, ordinal + 1);
    const spec = raw.gpu_spec ?? {};
    const memory = number(spec.vram_gb);
    return [{ ...blankOffer(),
      id: `rentgpu-${hash(`${key}|${ordinal}`)}`, provider: platform?.name ?? raw.platform,
      providerUrl: platform?.url ?? null, region: str(raw.platform_region), gpu: raw.gpu_model,
      memory: memory > 0 ? memory : null, hourly: price, availability: str(raw.stock),
      chip: chipOf(raw.gpu_model), priority: platform?.priority ?? 'P1',
      tags: ['二手报价', ...(raw.data_status === 'stale' ? ['待核实'] : [])],
      gpuInterconnect: str(spec.interconnect), source: 'rentgpu.link',
      sourceUrl: `https://rentgpu.link/platform/${encodeURIComponent(raw.platform)}`,
      updatedAt: timestamp(raw.fetched_at), status: str(raw.data_status) ?? 'unknown',
      notes: [str(raw.billing_notes), str(spec.interconnect) ? '互联字段为GPU芯片规格，非已核验的实例拓扑或网络配置' : null, `上游采集方式：${str(raw.src) ?? 'unknown'}`, '来源：rentgpu.link，CC BY 4.0；非本站直采价格。'].filter(Boolean).join('；'),
      priceType: str(raw.price_type)
    }];
  });
  return { offers, errors, citation: payload.citation ?? null, upstreamMeta: payload.meta };
}
export function parseDirectory(html, base, { includeCounts = false } = {}) {
  const seen = new Set();
  return all(htmlTree(html), n => n.tag === 'a' && hasClass(n, 'platform-grid')).flatMap(n => {
    const pageUrl = safeUrl(n.attrs.href, base);
    const slug = pageUrl && new URL(pageUrl).pathname.match(/^\/platform\/([^/]+)\/?$/)?.[1];
    const name = textOf(all(n, c => hasClass(c, 'cell-text'))[0]);
    if (!slug || !name || seen.has(slug)) return [];
    seen.add(slug);
    return [{ slug, name, region: n.attrs['data-cn'] === '1' ? '国内' : n.attrs['data-gl'] === '1' ? '海外' : null, pageUrl, ...(includeCounts ? { advertisedOffers: number(textOf(all(n, c => hasClass(c, 'count-col'))[0])) } : {}) }];
  });
}
export function parsePlatformLinks(html, base = 'https://gpuprice.cn/') {
  const seen = new Set();
  return links(htmlTree(html), base).flatMap(link => {
    const url = new URL(link.url), slug = url.pathname.match(/^\/platform\/([^/]+)\/?$/)?.[1];
    if (url.origin !== new URL(base).origin || !slug || seen.has(slug)) return [];
    seen.add(slug);
    return [{ slug, pageUrl: link.url, name: str(link.attrs.title) ?? str(link.text) }];
  });
}
export function parsePlatformPage(html, pageUrl, platform = {}) {
  const root = htmlTree(html), found = links(root, pageUrl);
  const official = found.find(n => /去官网|访问官网|官方网站|官网直达/.test(n.text) && !AGGREGATORS.has(new URL(n.url).hostname));
  const pageUpdatedAt = timestamp(jsonLd(html).find(n => n['@type'] === 'WebPage')?.dateModified);
  const description = inspectHomepage(html, pageUrl).description;
  const intro = all(root, n => n.tag === 'p' && hasClass(n, 'lede')).map(n => textOf(n)).join(' ');
  const pagePriceType = /今天读到\s*\d+\s*种显卡的按量价/.test(intro) ? 'ondemand'
    : /今天读到\s*\d+\s*种显卡的(?:包月|长租|按周|按天)/.test(intro) ? 'term'
    : /暂未读到.*公开价格/.test(intro) ? 'no-public-price' : 'unknown';
  const rows = all(root, n => n.tag === 'a' && hasClass(n, 'platform-offer-grid') && hasClass(n, 'row'));
  const offers = [], errors = [], exclusions = [];
  const exclude = (reason, gpu, notes, sourceUrl) => exclusions.push({ reason, gpu, notes, sourceUrl });
  for (const row of rows) {
    const cells = row.children.filter(n => typeof n !== 'string' && n.tag === 'span');
    const gpu = textOf(cells[0], n => hasClass(n, 'note'));
    const priceText = textOf(cells[1]);
    const hourly = number(priceText.match(/^[≈~]?\s*[¥￥]\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:\/(?:时|小时))?$/)?.[1]?.replaceAll(',', ''));
    const sourceUrl = safeUrl(row.attrs.href, pageUrl);
    const notes = all(cells[0] ?? { attrs: {}, children: [] }, n => hasClass(n, 'note')).map(n => textOf(n)).join('；');
    if (!gpu || hourly === null || !sourceUrl) {
      errors.push({ source: pageUrl, stage: 'parse', message: 'Rejected malformed platform price row' });
      exclude('invalid-row', gpu, notes, sourceUrl); continue;
    }
    if (platform.priceBasis !== 'per-gpu-hour') {
      exclude('unproven-unit', gpu, notes, sourceUrl); continue;
    }
    // The page explicitly distinguishes hourly on-demand rows from term prices.
    // A monthly option mentioned in an on-demand row is not that row's price.
    const termNote = /包月|月租|长租|按周|按天|包日|包年|按年/i.test(notes);
    if (pagePriceType === 'term' || termNote && (pagePriceType !== 'ondemand' || /折算|换算/.test(notes))) {
      exclude('term-conversion', gpu, notes, sourceUrl); continue;
    }
    if (/spot|抢占|竞价/i.test(notes)) { exclude('spot-not-supported', gpu, notes, sourceUrl); continue; }
    // Hardware phrases such as 单卡显存 are not price-unit evidence. Require
    // affirmative pricing/conversion language, and let negation override it.
    const unitNote = notes.replace(/\s+/g, '');
    const negatedNormalization = /(?:尚未|还未|暂未|并未|未|没有|未经|不(?:再|会|能|可)?)[^，。；;]{0,12}(?:折算|换算|归一化)|(?:不是|并非|并不代表|不代表|不按|非)(?:每卡|单卡)(?:价|计价)/.test(unitNote);
    const perCard = /(?:已|已经)(?:折算|换算|归一化)(?:成|为|到)(?:每卡|单卡)|(?:按|以)(?:每卡|单卡)(?:价格|价)(?:列出|列示|展示|标注|计价|计费)|整机(?:价格|价)[^，。；;]{0,40}[÷/]卡数/.test(unitNote);
    // These are the source's on-demand shorthand notes. The displayed rate
    // is already normalized; retain it without dividing by GPU count again.
    const normalizedBundle = pagePriceType === 'ondemand' && /\d+卡整机折算/.test(unitNote);
    const normalizedSeconds = pagePriceType === 'ondemand' && /按秒计费/.test(unitNote) && /已(?:经)?(?:折算|换算)/.test(unitNote);
    if (negatedNormalization || /整机|整台独立服务器/.test(notes) && !(perCard || normalizedBundle)
      || /折算|换算/.test(notes) && !(perCard || normalizedBundle || normalizedSeconds)) {
      exclude('unproven-unit', gpu, notes, sourceUrl); continue;
    }
    const bundle = notes.match(/(?:官网报\s*)?(\d+)\s*卡整机|整机\s*(\d+)\s*卡/);
    const gpuCount = bundle ? number(bundle[1] ?? bundle[2]) : null;
    const stockText = textOf(cells.find(n => hasClass(n, 'stock-col')));
    const count = stockText.match(/^(\d+)\s*(张|卡|块)$/)?.[1];
    const stock = count === undefined ? null : Number(count);
    offers.push({ ...blankOffer(), id: `gpuprice-${hash(sourceUrl.startsWith(`${pageUrl}/`) ? sourceUrl : `${pageUrl}|${sourceUrl}`)}`, provider: platform.name ?? null,
      providerUrl: official?.url ?? null, region: platform.region ?? null, gpu,
      memory: number(gpu.match(/\b(\d+)\s*GB\b/i)?.[1]), hourly, stock,
      gpuCount: gpuCount > 0 ? gpuCount : null, ...(gpuCount > 0 ? { minGpuCount: gpuCount } : {}),
      availability: stock === null ? null : stock > 0 ? 'available' : 'unavailable', chip: chipOf(gpu),
      priority: platform.priority ?? 'P1', tags: ['二手报价'], source: 'gpuprice.cn (secondhand)', sourceKind: 'aggregate', sourceUrl,
      sourcePlatformUrl: pageUrl, status: 'reference', priceType: 'ondemand',
      unitEvidence: { sourceUrl: platform.unitSourceUrl ?? SOURCES.summary, declaredBasis: platform.priceBasis, pagePriceType, normalizationNote: notes || null },
      notes: [notes, gpuCount > 1 ? `上游每卡时价对应 ${gpuCount} 卡整机购买约束，不代表可单独购买一张卡` : null,
        'GPU价网公开平台页二手报价；逐条抓取时间未公开；连续30天金额为估算，非包月报价。',
        pageUpdatedAt ? `上游页面更新时间：${pageUpdatedAt}` : null, description].filter(Boolean).join('；')
    });
  }
  if (rows.length && platform.priceBasis !== 'per-gpu-hour') errors.push({ source: pageUrl, stage: 'parse', message: 'Skipped prices: per-GPU-hour billing basis not established by source unit declaration' });
  const priceAudit = { pagePriceType, candidateRows: rows.length, acceptedRows: offers.length,
    excludedRows: exclusions.length, reasons: Object.fromEntries([...new Set(exclusions.map(e => e.reason))].sort().map(reason => [reason, exclusions.filter(e => e.reason === reason).length])) };
  return { url: official?.url ?? null, description, offers, errors, exclusions, priceAudit, pageUpdatedAt };
}
export async function mapLimit(items, concurrency, task) {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('Concurrency must be a positive integer');
  const results = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(items.length, concurrency) }, async () => {
    while (next < items.length) { const index = next++; results[index] = await task(items[index], index); }
  }));
  return results;
}
export async function fetchResource(url, { fetchImpl = fetch, timeoutMs = 10000, maxBytes = 4 * 1024 * 1024, method = 'GET', headers = {}, body } = {}) {
  const checkedAt = new Date().toISOString();
  const base = { url, checkedAt, finalUrl: url, httpStatus: null, text: '', error: null };
  if (!safeUrl(url)) return { ...base, status: 'unknown-url' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let reader;
  try {
    const response = await fetchImpl(url, { method, body, signal: controller.signal, redirect: 'follow', headers: { 'user-agent': 'Compute-Insight/2.0 (public-source catalog; bounded crawler)', accept: 'text/html,application/json,application/rss+xml,application/atom+xml;q=0.9,*/*;q=0.5', ...headers } });
    base.finalUrl = response.url || url; base.httpStatus = response.status;
    if (!response.ok) { await response.body?.cancel(); return { ...base, status: `http-${response.status}`, error: `HTTP ${response.status}` }; }
    if (Number(response.headers.get('content-length')) > maxBytes) { await response.body?.cancel(); return { ...base, status: 'too-large', error: `Response exceeds ${maxBytes} bytes` }; }
    reader = response.body?.getReader();
    let length = 0; const chunks = [];
    if (reader) while (true) {
      const { value, done } = await reader.read(); if (done) break;
      length += value.length;
      if (length > maxBytes) { await reader.cancel(); return { ...base, status: 'too-large', error: `Response exceeds ${maxBytes} bytes` }; }
      chunks.push(Buffer.from(value));
    }
    return { ...base, status: 'online', text: Buffer.concat(chunks).toString('utf8') };
  } catch (error) {
    return { ...base, status: controller.signal.aborted ? 'timeout' : 'unreachable', error: error.cause?.message ?? error.message };
  } finally { clearTimeout(timer); reader?.releaseLock(); }
}
export function parseFeed(xml, sourceUrl) {
  const read = (body, tag) => {
    const raw = body.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1] ?? '';
    return textOf(htmlTree(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')));
  };
  const items = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(([, , body]) => {
    const atomLink = [...body.matchAll(/<link\b([^>]*)>/gi)].map(m => attrs(m[1])).find(a => !a.rel || a.rel === 'alternate');
    return { title: read(body, 'title'), link: safeUrl(atomLink?.href ?? read(body, 'link'), sourceUrl), description: read(body, 'description') || read(body, 'summary'), pubDate: read(body, 'pubDate') || read(body, 'updated'), sourceUrl };
  }).filter(item => {
    if (!item.link) return false;
    try { return !/(?:^|\/)(?:undefined|null)(?:\/|$)/i.test(decodeURIComponent(new URL(item.link).pathname)); }
    catch { return false; }
  });
  items.sort((a, b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0));
  const seen = new Set();
  return items.filter(item => { if (seen.has(item.link)) return false; seen.add(item.link); return true; }).slice(0, 30);
}
const aliases = new Map([
  ['Cloudrift', 'CloudRift'], ['Jarvislabs', 'JarvisLabs'],
  ['Akamai / Linode', 'Akamai Cloud（Linode）'], ['Salad', 'SaladCloud'], ['GPUTW', 'GPUtw.ai'],
  ['魔搭', 'ModelScope 魔搭'], ['modelscope', 'ModelScope 魔搭'], ['魔塔modelscope', 'ModelScope 魔搭'],
  ['UCloud 优刻得', 'UCloud'], ['Lambda（美国）', 'Lambda'], ['RunPod（美国）', 'RunPod'], ['Vast.ai（美国）', 'Vast.ai'],
  ['PPIO', 'PPIO 派欧云'], ['JYgpu极智算', '极智算'], ['CANNLab', 'CANNLab']
]);
export const canonicalName = name => /on[el]*linkai|万联易算/i.test(name) ? 'OneLinkAI 万联易算' : /modelscope|modescope/i.test(name) ? 'ModelScope 魔搭' : aliases.get(name) ?? name;
// Supplementary identities verified from public pages, never guessed domains.
// The registry records requested coverage, not fabricated free/paid offers.
const supplemental = [
  { name: '万联易算OnLinkAI', url: 'https://www.onelinkai.cloud/', evidence: 'https://www.sdaai.org.cn/newsinfo/11156091.html' },
  { name: '智川云', url: null, evidence: 'https://docs.gpuhome.cc/' },
  { name: '骋风算力', url: 'https://www.cfgpu.com/', evidence: 'https://doc.cfgpu.com/index.html' },
  { name: 'CANNLab', url: 'https://gitcode.com/org/cann/cannlab', evidence: 'https://gitcode.com/org/cann/cannlab' },
  { name: 'ModelScope 魔搭', url: 'https://www.modelscope.cn/', evidence: 'https://github.com/modelscope/modelscope/blob/master/README_zh.md' }
];
function makePlatform(p, preserve = false) {
  const savedUrl = preserve ? safeUrl(p.url) : null;
  return { name: canonicalName(p.name), url: savedUrl, urlStatus: savedUrl ? 'stale' : 'unknown', region: p.region ?? null, type: p.type ?? '算力平台', priority: p.priority ?? 'P1', description: preserve ? cleanMetadata(p.description) : null, status: savedUrl ? 'stale' : 'unknown-url', checkedAt: null, pricingUrl: preserve ? safeUrl(p.pricingUrl) : null, promoUrl: preserve ? safeUrl(p.promoUrl) : null, rssUrl: preserve ? safeUrl(p.rssUrl) : null };
}
export async function runIngestion({ registry = [], previous = {}, plan = '', knowledge = {}, concurrency = 6, timeoutMs = 10000, fetchImpl = fetch, includeSupplemental = true, onProgress = () => {} } = {}) {
  const now = new Date().toISOString(), sourceHealth = [], errors = [], rssItems = [];
  const cached = new Map(), byName = new Map(), byRentSlug = new Map();
  const add = (p, preserve = false) => {
    const name = canonicalName(p.name);
    if (!byName.has(name)) byName.set(name, makePlatform(p, preserve));
    return byName.get(name);
  };
  registry.filter(p => p.type !== '数据来源').forEach(p => add(p, previous.meta?.ingestionVersion === 2));
  for (const line of plan.split('\n')) {
    const match = line.match(/^(GPU 租赁|分布式算力|智算平台|公有云)\s+(.+?)\s+(P[012])\s*$/);
    if (match) Object.assign(add({ name: match[2] }), { type: match[1], priority: match[3], region: '国内' });
  }
  if (includeSupplemental) supplemental.forEach(p => add({ ...p, region: '国内' }));
  const knowledgePlatforms = (knowledge.missingPlatforms ?? []).filter(p => str(p.name));
  knowledgePlatforms.forEach(p => add({ ...p, region: '国内' }));
  async function get(url, name, stage) {
    if (!cached.has(url)) cached.set(url, (async () => {
      const result = await fetchResource(url, { fetchImpl, timeoutMs });
      const { text: body, ...health } = result;
      sourceHealth.push({ name, stage, ...health });
      if (result.status !== 'online') errors.push({ source: url, stage, status: result.status, message: result.error });
      return result;
    })());
    return cached.get(url);
  }
  function invalid(url, stage, error) {
    errors.push({ source: url, stage, status: 'invalid-data', message: error.message });
    const health = sourceHealth.find(h => h.url === url); if (health) health.status = 'invalid-data';
  }
  const [rentResponse, summaryResponse, directoryResponse, rentHome, gpuHome] = await mapLimit([
    [SOURCES.rent, 'GPU算力雷达 API'], [SOURCES.summary, 'GPU价网市场摘要'], [SOURCES.directory, 'GPU价网平台目录'], [SOURCES.rentHome, 'GPU算力雷达首页'], [SOURCES.gpuHome, 'GPU价网首页']
  ], concurrency, ([url, name]) => get(url, name, 'source'));
  let rentPayload = null, rentParsed = null, marketSummary = null;
  if (rentResponse.status === 'online') try {
    rentPayload = JSON.parse(rentResponse.text); rentParsed = parseRentPrices(rentPayload);
    if (!rentParsed.offers.length) throw new Error('API returned no valid offers');
  } catch (error) { rentPayload = null; rentParsed = null; invalid(SOURCES.rent, 'parse', error); }
  if (summaryResponse.status === 'online') try {
    const summary = JSON.parse(summaryResponse.text);
    if (!summary.totals || !Array.isArray(summary.gpus)) throw new Error('Expected summary totals and GPU summaries');
    marketSummary = { ...summary, sourceUrl: SOURCES.summary, kind: 'market-summary-only', retrievedAt: summaryResponse.checkedAt };
  } catch (error) { invalid(SOURCES.summary, 'parse', error); }
  let directory = [];
  if (directoryResponse.status === 'online') {
    directory = parseDirectory(directoryResponse.text, SOURCES.directory, { includeCounts: true });
    if (!directory.length) invalid(SOURCES.directory, 'parse', new Error('No platform directory rows recognized'));
  }
  const directorySnapshot = { sourceUrl: SOURCES.directory, checkedAt: directoryResponse.checkedAt,
    status: directoryResponse.status === 'online' && !directory.length ? 'invalid-data' : directoryResponse.status,
    entries: directory.map(entry => ({ ...entry })),
    homepage: { sourceUrl: SOURCES.gpuHome, checkedAt: gpuHome.checkedAt, status: gpuHome.status,
      platforms: gpuHome.status === 'online' ? parsePlatformLinks(gpuHome.text, SOURCES.gpuHome) : [] } };
  onProgress(`Discovered ${directory.length} GPU价网 platforms; rentgpu ${rentPayload?.offers.length ?? 0} source offers.`);
  const directoryNames = new Set();
  directory = directory.map(p => {
    const name = canonicalName(p.name);
    const result = directoryNames.has(name) ? { ...p, name: `${name}（${p.slug}）` } : p;
    directoryNames.add(name); return result;
  });
  directory.forEach(p => add(p));
  const rentLinks = rentHome.status === 'online' ? links(htmlTree(rentHome.text), SOURCES.rentHome).filter(n => /^\/platform\/[^/]+\/?$/.test(new URL(n.url).pathname)) : [];
  const rentNames = new Map(rentLinks.map(n => [new URL(n.url).pathname.split('/')[2], n.text.replace(/（[^）]*）\s*$/, '').trim()]));
  const rentSlugs = [...new Set([...(rentPayload?.offers ?? []).map(o => o.platform), ...rentNames.keys()])];
  const directoryResults = await mapLimit(directory, concurrency, async entry => {
    const platform = add(entry), response = await get(entry.pageUrl, entry.name, 'directory-detail');
    if (response.status !== 'online') return { entry, failed: true, offers: [] };
    const declaredUnit = marketSummary?.unit ?? '';
    const priceBasis = /单卡/.test(declaredUnit) && /小时/.test(declaredUnit) && /人民币/.test(declaredUnit) ? 'per-gpu-hour' : null;
    const parsed = parsePlatformPage(response.text, entry.pageUrl, { ...platform, priceBasis });
    if (parsed.url) { platform.url = parsed.url; platform.urlStatus = 'directory-verified'; }
    if (parsed.description) platform.description = parsed.description;
    errors.push(...parsed.errors);
    const health = sourceHealth.find(h => h.url === entry.pageUrl);
    Object.assign(health, { officialUrl: parsed.url, parsedOfferCount: parsed.offers.length, pageUpdatedAt: parsed.pageUpdatedAt, priceAudit: parsed.priceAudit, advertisedOfferCount: entry.advertisedOffers });
    return { entry, ...parsed };
  });
  onProgress(`Read ${directoryResults.filter(r => !r.failed).length} platform detail pages; resolving rentgpu official links.`);
  await mapLimit(rentSlugs, concurrency, async slug => {
    const pageUrl = `https://rentgpu.link/platform/${encodeURIComponent(slug)}`;
    const response = await get(pageUrl, slug, 'directory-detail');
    let name = rentNames.get(slug) || directory.find(p => p.slug === slug)?.name || slug;
    if (response.status === 'online') {
      const heading = textOf(all(htmlTree(response.text), n => n.tag === 'h1')[0]);
      name = heading.split(/\s*怎么样|\s*GPU\s*租|\s*价格与评测/)[0] || name;
    }
    name = canonicalName(name.replace(/（[^）]*）\s*$/, '').trim());
    const platform = add({ name, region: rentPayload?.offers.find(o => o.platform === slug)?.platform_region });
    byRentSlug.set(slug, platform);
    if (response.status !== 'online') return;
    const found = links(htmlTree(response.text), pageUrl);
    let official = found.find(n => /官网|^去.*看看/.test(n.text) && !AGGREGATORS.has(new URL(n.url).hostname))?.url;
    const go = found.find(n => new URL(n.url).hostname === 'rentgpu.link' && new URL(n.url).pathname.startsWith('/go/'))?.url;
    if (!official && go) {
      const jump = await get(go, name, 'official-link');
      if (jump.status === 'online') {
        if (!AGGREGATORS.has(new URL(jump.finalUrl).hostname)) official = jump.finalUrl;
        else {
          const refresh = all(htmlTree(jump.text), n => n.tag === 'meta' && n.attrs['http-equiv']?.toLowerCase() === 'refresh')[0];
          official = safeUrl(refresh?.attrs.content?.match(/url\s*=\s*(.+)$/i)?.[1]?.replace(/^["']|["']$/g, ''), go);
        }
      }
    }
    if ((!platform.url || platform.urlStatus === 'stale') && official && !AGGREGATORS.has(new URL(official).hostname)) {
      // Referral registrations are evidence for the origin, not the homepage itself.
      const parsed = new URL(official); platform.url = /register|signup|invite/i.test(parsed.pathname) ? `${parsed.origin}/` : official; platform.urlStatus = 'directory-verified';
    }
    Object.assign(sourceHealth.find(h => h.url === pageUrl), { officialUrl: platform.url });
  });
  if (includeSupplemental) for (const entry of supplemental) {
    const platform = add(entry);
    if (!platform.url && entry.url) { platform.url = entry.url; platform.urlStatus = 'reference'; }
    sourceHealth.push({ name: entry.name, url: entry.evidence, stage: 'identity-evidence', status: 'reference', checkedAt: null, officialUrl: platform.url });
    if (entry.name === '智川云' && !platform.url && !knowledgePlatforms.some(p => canonicalName(p.name) === '智川云' && safeUrl(p.url) && safeUrl(p.evidenceUrl))) {
      const docs = await get(entry.evidence, entry.name, 'identity-discovery');
      if (docs.status === 'online') platform.url = links(htmlTree(docs.text), entry.evidence).find(n => /官网|控制台|算力市场/.test(n.text) && new URL(n.url).hostname !== new URL(entry.evidence).hostname)?.url ?? null;
    }
  }
  // Reviewed identity corrections take precedence over aggregator directory URLs.
  for (const entry of knowledgePlatforms) {
    const platform = add(entry);
    const url = safeUrl(entry.url), evidence = safeUrl(entry.evidenceUrl);
    if (url && evidence) { platform.url = url; platform.urlStatus = 'reviewed-evidence'; }
    sourceHealth.push({ name: platform.name, url: evidence, stage: 'knowledge-identity', status: url && evidence ? 'reference' : 'unknown-url', checkedAt: null, officialUrl: url && evidence ? url : null, note: entry.status ?? null });
  }
  const platforms = [...byName.values()];
  onProgress(`Checking ${platforms.filter(p => p.url).length}/${platforms.length} known official homepages (concurrency ${concurrency}, timeout ${timeoutMs}ms).`);
  let completedHomepages = 0;
  await mapLimit(platforms, concurrency, async platform => {
    if (!platform.url) {
      platform.checkedAt = now;
      sourceHealth.push({ name: platform.name, url: null, stage: 'homepage', status: 'unknown-url', checkedAt: now, attempted: false, error: 'No evidence-backed official URL discovered' });
      errors.push({ source: null, name: platform.name, stage: 'homepage', status: 'unknown-url', message: 'No evidence-backed official URL discovered' });
      return;
    }
    const response = await get(platform.url, platform.name, 'homepage');
    let health = sourceHealth.find(h => h.url === platform.url && h.name === platform.name && h.stage === 'homepage');
    if (!health) {
      const { text: body, ...details } = response;
      health = { ...details, name: platform.name, stage: 'homepage' }; sourceHealth.push(health);
    }
    health.attempted = true; health.officialUrlStatus = platform.urlStatus;
    platform.checkedAt = response.checkedAt; platform.status = response.status;
    if (response.status === 'online') {
      const info = inspectHomepage(response.text, response.finalUrl);
      platform.description = info.description ?? info.title ?? platform.description;
      platform.pricingUrl = info.pricingUrl; platform.promoUrl = info.promoUrl; platform.rssUrl = info.rssUrl;
      Object.assign(health, info);
      // An HTTP 200 script-only shell is reachable, but does not expose parsed content.
      if (!info.title && !info.description) platform.status = 'online-no-metadata';
    }
    completedHomepages++;
    if (completedHomepages % 50 === 0) onProgress(`Checked ${completedHomepages}/${platforms.length} platform homepages.`);
  });
  const feeds = new Set(platforms.map(p => p.rssUrl).filter(Boolean));
  if (rentHome.status === 'online') inspectHomepage(rentHome.text, SOURCES.rentHome).discoveredLinks.rss.forEach(url => feeds.add(url));
  await mapLimit([...feeds], concurrency, async url => {
    const response = await get(url, 'RSS / Atom', 'rss');
    if (response.status === 'online') {
      if (!/<(?:rss|feed|rdf:RDF)\b/i.test(response.text)) invalid(url, 'rss', new Error('Discovered feed did not return RSS/Atom XML'));
      else rssItems.push(...parseFeed(response.text, url));
    }
  });
  if (rentPayload) rentParsed = parseRentPrices(rentPayload, byRentSlug);
  errors.push(...(rentParsed?.errors ?? []));
  let offers = [...(rentParsed?.offers ?? []), ...directoryResults.flatMap(r => r.offers)];
  const failedPages = new Set(directoryResults.filter(r => r.failed || r.errors?.length).map(r => r.entry.pageUrl));
  const failedProviders = new Set(directoryResults.filter(r => r.failed || r.errors?.length).map(r => canonicalName(r.entry.name)));
  const currentIds = new Set(offers.map(o => o.id));
  // Only our versioned, attributed output is eligible for a stale fallback. Legacy
  // invented seeds must disappear even when every upstream request is failing.
  if (previous.meta?.ingestionVersion === 2) for (const old of previous.aggregateOffers ?? previous.offers ?? []) {
    if (currentIds.has(old.id)) continue;
    const rentFailed = old.source === 'rentgpu.link' && !rentParsed;
    const gpuFailed = old.source === 'gpuprice.cn (secondhand)' && (!directory.length || failedPages.has(old.sourcePlatformUrl) || failedProviders.has(canonicalName(old.provider)) || [...failedPages].some(url => old.sourceUrl?.startsWith(`${url}/`)));
    if (rentFailed || gpuFailed) offers.push({ ...old, status: 'stale', notes: `${(old.notes ?? '').replace(/；本次来源抓取失败，保留历史报价与原始时间。/g, '')}；本次来源抓取失败，保留历史报价与原始时间。` });
  }
  offers = [...new Map(offers.map(o => [o.id, { ...o, collectedAt: o.status==='stale' ? o.collectedAt??null : sourceHealth.find(h=>h.url===(o.source==='rentgpu.link'?SOURCES.rent:o.sourcePlatformUrl))?.checkedAt??null, providerUrl: o.providerUrl ?? byName.get(canonicalName(o.provider))?.url ?? null }])).values()];
  platforms.sort((a, b) => a.priority.localeCompare(b.priority) || a.name.localeCompare(b.name, 'zh-CN'));
  sourceHealth.sort((a,b) => `${a.stage}:${a.url}`.localeCompare(`${b.stage}:${b.url}`));
  return finalizeIngestion({ platforms, catalog: {
    meta: { updatedAt: now, ingestionVersion: 2, sourceHealth, rssItems, errors, directorySnapshot,
      citations: [rentParsed?.citation ?? previous.meta?.citations?.find(c => c?.source === 'rentgpu.link'), marketSummary ? { source: 'GPU价网', source_url: 'https://gpuprice.cn/', license: marketSummary.license } : null].filter(Boolean),
      upstream: rentParsed?.upstreamMeta ?? null,
      coverage: { offers: offers.length, providersWithOffers: new Set(offers.map(o => o.provider)).size, platforms: platforms.length, officialUrls: platforms.filter(p => p.url).length, reachableHomepages: platforms.filter(p => p.status.startsWith('online')).length, unknownUrls: platforms.filter(p => !p.url).length, rentgpuOffers: offers.filter(o => o.source === 'rentgpu.link').length, gpupriceOffers: offers.filter(o => o.source === 'gpuprice.cn (secondhand)').length },
      limitations: ['报价来自公开聚合来源，非本站直接核验下单价。', 'GPU价网总量仅为市场摘要，实际采集数量见 coverage。', '官网仅抓取公开HTML，不登录、不执行JS；RSS仅使用页面明确提供的订阅链接。', 'GPU价网逐条抓取时间未公开时 updatedAt 为 null，页面时间保存在 notes。', '未知库存、月租、卡数和软件配置均为 null；GPU规格的互联信息不保证实例网络拓扑。', 'GPU价网仅采集明确按量报价，包月/长租/抢占报价不做推算。']
    }, offers, marketSummary
  } });
}

// Shared output boundary also upgrades already-attributed v2 snapshots without
// fetching again or changing their observation times.
export function finalizeIngestion({ catalog, platforms }) {
  const platformGroups = new Map();
  for (const platform of platforms) {
    const name = canonicalName(platform.name);
    if (!platformGroups.has(name)) platformGroups.set(name, []);
    platformGroups.get(name).push({ ...platform, name });
  }
  const newestFirst = (a, b) => (Date.parse(b.checkedAt) || 0) - (Date.parse(a.checkedAt) || 0);
  platforms.splice(0, platforms.length, ...[...platformGroups.values()].map(group => {
    group.sort(newestFirst);
    const merged = { ...group[0] };
    for (const key of ['url', 'description', 'pricingUrl', 'promoUrl', 'rssUrl']) merged[key] ??= group.find(p => p[key])?.[key] ?? null;
    return merged;
  }));
  platforms.sort((a,b) => (a.priority ?? 'P1').localeCompare(b.priority ?? 'P1') || a.name.localeCompare(b.name, 'zh-CN'));
  const platformByName = new Map(platforms.map(p => [p.name, p]));
  for (const offer of catalog.offers) {
    offer.provider = canonicalName(offer.provider);
    offer.providerUrl = platformByName.get(offer.provider)?.url ?? offer.providerUrl ?? null;
    offer.cpu ??= null; offer.ram ??= null; offer.disk ??= null;
    offer.gpuInterconnect ??= offer.source === 'rentgpu.link' ? offer.interconnect : null;
    if (offer.source === 'rentgpu.link') {
      offer.interconnect = null;
      if (offer.gpuInterconnect && !/芯片规格/.test(offer.notes ?? '')) offer.notes = `${offer.notes ?? ''}；互联字段为GPU芯片规格，非已核验的实例拓扑或网络配置`;
    }
    if (offer.source === 'gpuprice.cn (secondhand)' && !offer.sourcePlatformUrl) {
      const match = offer.sourceUrl?.match(/^(https:\/\/gpuprice\.cn\/platform\/[^/]+)(?:\/|$)/);
      offer.sourcePlatformUrl = match?.[1] ?? catalog.meta.sourceHealth.find(h => h.stage === 'directory-detail' && canonicalName(h.name) === offer.provider && /^https:\/\/gpuprice\.cn\/platform\/[^/]+$/.test(h.url ?? ''))?.url ?? null;
    }
  }
  for (const health of catalog.meta.sourceHealth) {
    if (health.name) health.name = canonicalName(health.name);
    if ('title' in health) health.title = cleanMetadata(health.title, 1000);
    if ('description' in health) health.description = cleanMetadata(health.description);
  }
  for (const platform of platforms) {
    platform.description = cleanMetadata(platform.description);
    platform.urlStatus ??= platform.url ? 'directory-verified' : 'unknown';
  }
  const homepageGroups = new Map();
  for (const health of catalog.meta.sourceHealth.filter(h => h.stage === 'homepage')) {
    if (!homepageGroups.has(health.name)) homepageGroups.set(health.name, []);
    homepageGroups.get(health.name).push(health);
  }
  catalog.meta.sourceHealth = catalog.meta.sourceHealth.filter(h => h.stage !== 'homepage').concat([...homepageGroups.values()].map(group => {
    group.sort(newestFirst);
    return group.length === 1 ? group[0] : { ...group[0], observations: group.map(h => ({ url: h.url, status: h.status, checkedAt: h.checkedAt, attempted: h.attempted ?? Boolean(h.url) })) };
  }));
  // Superseded alias failures stay in sourceHealth.observations, not current errors.
  catalog.meta.errors = catalog.meta.errors.filter(error => {
    if (error.stage !== 'homepage') return true;
    const group = [...platformGroups.values()].find(ps => ps.some(p => error.source ? p.url === error.source : p.name === canonicalName(error.name)));
    if (!group || group.length < 2) return true;
    const current = platformByName.get(group[0].name);
    return error.status === 'unknown-url' ? !current.url : !current.status?.startsWith('online');
  });
  catalog.meta.rssItems.sort((a,b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0));
  catalog.meta.coverage = { ...catalog.meta.coverage,
    offers: catalog.offers.length, providersWithOffers: new Set(catalog.offers.map(o => o.provider)).size,
    platforms: platforms.length, officialUrls: platforms.filter(p => p.url).length,
    reachableHomepages: platforms.filter(p => p.status?.startsWith('online')).length,
    failedHomepages: platforms.filter(p => p.url && !p.status?.startsWith('online')).length,
    unknownUrls: platforms.filter(p => !p.url).length,
    rentgpuOffers: catalog.offers.filter(o => o.source === 'rentgpu.link').length,
    gpupriceOffers: catalog.offers.filter(o => o.source === 'gpuprice.cn (secondhand)').length
  };
  return { catalog, platforms };
}
