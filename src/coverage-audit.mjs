import { canonicalName, parseDirectory, parsePlatformLinks, parsePlatformPage, SOURCES } from './ingestion.mjs';

const nameKey = name => String(canonicalName(name ?? '')).toLowerCase();
const compare = (a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
const urlKey = value => { try { const u = new URL(value); return `${u.origin}${u.pathname.replace(/\/$/, '')}`; } catch { return null; } };
const count = value => Number.isInteger(value) && value >= 0 ? value : 0;
const official = offer => offer.sourceKind?.startsWith('official-') && offer.status !== 'stale';
const aggregate = offer => offer.sourceKind === 'aggregate' || ['rentgpu.link', 'gpuprice.cn (secondhand)'].includes(offer.source);

function planRequirements(plan) {
  const entries = new Map();
  const add = (name, originalName, type = null, priority = null) => {
    const key = nameKey(name);
    if (!entries.has(key)) entries.set(key, { name: canonicalName(name), aliases: [], type, priority });
    const entry = entries.get(key);
    if (!entry.aliases.includes(originalName)) entry.aliases.push(originalName);
  };
  for (const line of plan.split('\n')) {
    const match = line.match(/^(GPU 租赁|分布式算力|智算平台|公有云)\s+(.+?)\s+(P[012])\s*$/);
    if (match) add(match[2], match[2], match[1], match[3]);
  }
  // Explicit names from the prose portion of plan.md. These are identities only,
  // never inferred free tiers, rates, URLs, stock or software compatibility.
  for (const [name, aliases] of [
    ['极智算', ['JYgpu极智算']], ['算家云', ['算家云']], ['AutoDL', ['autodl']],
    ['OneLinkAI 万联易算', ['万联易算OnLinkAI', 'OneLinkAI', 'OnLinkAI']],
    ['ModelScope 魔搭', ['魔塔modelscope', 'modescope.cn/home', 'ModelScope 魔搭']],
    ['智川云', ['智川云']], ['骋风算力', ['骋风算力']], ['CANNLab', ['cannlab']]
  ]) for (const alias of aliases) if (plan.toLowerCase().includes(alias.toLowerCase())) add(name, alias);
  return [...entries.values()].map(e => ({ ...e, aliases: e.aliases.sort(compare) })).sort((a,b) => compare(a.name,b.name));
}

/**
 * Deterministic, read-only snapshot report. Production callers need only
 * {catalog, platforms, plan}; runIngestion supplies meta.directorySnapshot and
 * per-page sourceHealth.priceAudit. HTML/pages overrides support offline audits
 * against captured public pages without mutating catalog or starting a crawler.
 */
export function buildCoverageAudit({ catalog = {}, platforms = [], plan = '', directoryHtml, homeHtml, pages = [], summary = catalog.marketSummary, checkedAt } = {}) {
  const recorded = catalog.meta?.directorySnapshot;
  const directoryEntries = directoryHtml === undefined ? recorded?.entries ?? [] : parseDirectory(directoryHtml, SOURCES.directory, { includeCounts: true });
  const homeLinks = homeHtml === undefined ? recorded?.homepage?.platforms ?? [] : parsePlatformLinks(homeHtml, SOURCES.gpuHome);
  const offers = catalog.offers ?? [];
  const registry = [...platforms].sort((a,b) => compare(a.name,b.name) || compare(a.url,b.url));
  const health = [...(catalog.meta?.sourceHealth ?? [])].sort((a,b) => compare(b.checkedAt ?? '',a.checkedAt ?? '') || compare(a.name,b.name));
  const pageByUrl = new Map(pages.map(page => [urlKey(page.pageUrl ?? page.url), page]));
  const declaredUnit = summary?.unit ?? '';
  const basis = /人民币/.test(declaredUnit) && /单卡/.test(declaredUnit) && /小时/.test(declaredUnit) ? 'per-gpu-hour' : null;
  const pricing = name => {
    const matching = offers.filter(o => nameKey(o.provider) === nameKey(name));
    const officialOffers = matching.filter(official).length, aggregateOffers = matching.filter(aggregate).length;
    return { officialOffers, aggregateOffers, status: officialOffers ? 'official' : aggregateOffers ? 'aggregate-only' : 'no-price' };
  };
  const exclusions = [];
  const entries = directoryEntries.map(entry => {
    const stored = pageByUrl.get(urlKey(entry.pageUrl));
    const observed = health.find(h => h.stage === 'directory-detail' && urlKey(h.url) === urlKey(entry.pageUrl));
    let pageStatus = stored?.status ?? observed?.status ?? 'not-observed';
    const parsed = stored?.html !== undefined && pageStatus === 'online'
      ? parsePlatformPage(stored.html, entry.pageUrl, { ...entry, priceBasis: basis }) : null;
    const audit = parsed?.priceAudit ?? observed?.priceAudit ?? null;
    const officialUrl = parsed?.url ?? observed?.officialUrl ?? null;
    const byUrl = officialUrl ? registry.filter(p => urlKey(p.url) === urlKey(officialUrl)) : [];
    const byName = registry.filter(p => nameKey(p.name) === nameKey(entry.name) || p.name === `${canonicalName(entry.name)}（${entry.slug}）`);
    // Do not collapse distinct services sharing a homepage or a display name.
    const registered = byUrl.find(p => byName.includes(p)) ?? (byUrl.length === 1 ? byUrl[0] : byName.length === 1 ? byName[0] : null);
    const accepted = audit ? count(audit.acceptedRows) : observed?.parsedOfferCount ?? null;
    const candidates = audit ? count(audit.candidateRows) : null;
    for (const [reason, total] of Object.entries(audit?.reasons ?? {}).sort(([a],[b]) => compare(a,b))) {
      exclusions.push({ name: registered?.name ?? entry.name, slug: entry.slug, sourceUrl: entry.pageUrl, reason, count: total });
    }
    const advertised = entry.advertisedOffers ?? null;
    const priceStatus = pageStatus !== 'online' ? 'fetch-not-successful'
      : accepted > 0 ? 'quote-covered'
      : candidates > 0 ? 'excluded-rows'
      : candidates === 0 && advertised > 0 ? 'advertised-without-rows'
      : candidates === 0 ? 'no-public-rows' : 'not-audited';
    return { ...entry, registered: Boolean(registered), registeredName: registered?.name ?? null,
      officialUrl: registered?.url ?? officialUrl, pageStatus, priceStatus,
      candidateRows: candidates, parsedOffers: accepted, excludedRows: audit?.excludedRows ?? null,
      advertisedOfferCount: advertised,
      ...pricing(registered?.name ?? entry.name) };
  }).sort((a,b) => compare(a.slug,b.slug));
  exclusions.sort((a,b) => compare(a.slug,b.slug) || compare(a.reason,b.reason));
  const planEntries = planRequirements(plan).map(required => {
    const platform = registry.find(p => nameKey(p.name) === nameKey(required.name));
    return { ...required, registered: Boolean(platform), url: platform?.url ?? null,
      homepageStatus: platform?.status ?? null, ...pricing(platform?.name ?? required.name),
      ...(!platform ? { status: 'missing' } : {}) };
  });
  const homeMissing = homeLinks.filter(h => !entries.some(e => e.slug === h.slug)).map(h => ({ ...h })).sort((a,b) => compare(a.slug,b.slug));
  const totals = summary?.totals ?? {};
  return {
    checkedAt: checkedAt ?? recorded?.checkedAt ?? catalog.meta?.updatedAt ?? null,
    summary: {
      platforms: registry.length, offers: offers.length, providersWithOffers: new Set(offers.map(o => nameKey(o.provider))).size,
      officialOffers: offers.filter(official).length, aggregateOffers: offers.filter(aggregate).length,
      planRequired: planEntries.length, planRegistered: planEntries.filter(e => e.registered).length,
      directoryDiscovered: entries.length, directoryRegistered: entries.filter(e => e.registered).length,
      pagesFetched: entries.filter(e => e.pageStatus === 'online').length,
      pagesAudited: entries.filter(e => e.candidateRows !== null).length,
      pagesWithParsedOffers: entries.filter(e => e.parsedOffers > 0).length,
      parsedGpupriceOffers: entries.reduce((sum,e) => sum + count(e.parsedOffers),0),
      candidateRows: entries.reduce((sum,e) => sum + count(e.candidateRows),0),
      excludedRows: exclusions.reduce((sum,e) => sum + count(e.count),0),
      advertisedPricedPlatforms: totals.pricedPlatforms ?? null, advertisedOffers: totals.offers ?? null,
      directoryAdvertisedPricedPlatforms: entries.filter(e => e.advertisedOfferCount > 0).length,
      directoryAdvertisedOffers: entries.reduce((sum,e) => sum + count(e.advertisedOfferCount),0)
    },
    planEntries,
    directory: { sourceUrl: SOURCES.directory, checkedAt: checkedAt ?? recorded?.checkedAt ?? null,
      status: directoryHtml === undefined ? recorded?.status ?? 'not-observed' : 'snapshot',
      completeSnapshot: directoryHtml !== undefined || recorded?.status === 'online',
      discovered: entries.length, registered: entries.filter(e => e.registered).length,
      missing: entries.filter(e => !e.registered), entries,
      homeLinked: homeLinks.length, homeMissing,
      advertisedWithoutRows: entries.filter(e => e.priceStatus === 'advertised-without-rows') },
    exclusions,
    limitations: ['目录数量、来源宣称报价数、解析行数和官网直采覆盖分别统计，不互相替代。',
      '包月/按天/按周/长租折算价、单位不明的整机价不伪装为按量单卡时价；排除原因见 exclusions。',
      '聚合页面按型号展示的行可能少于目录宣称的原始报价总数；无行时不采入其他平台推荐价格。',
      '目录与报价页可在不同时间更新；本报告只描述输入快照，不保证实时库存。']
  };
}
