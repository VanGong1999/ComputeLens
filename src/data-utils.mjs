export function normalizeOffer(offer) {
  return {
    id: offer.id ?? `${offer.provider}-${offer.gpu}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    provider: offer.provider ?? '未知平台',
    region: offer.region ?? '中国大陆',
    gpu: offer.gpu ?? '未知芯片',
    memory: Number(offer.memory ?? 0),
    gpuCount: Number(offer.gpuCount ?? 1),
    hourly: offer.hourly === null || offer.hourly === undefined || offer.hourly === '' ? null : Number(offer.hourly),
    monthly: offer.monthly ? Number(offer.monthly) : 0,
    stock: Number(offer.stock ?? 0),
    cpu: offer.cpu ?? '—',
    ram: offer.ram ?? '—',
    disk: offer.disk ?? '—',
    chip: offer.chip ?? 'nvidia',
    priority: offer.priority ?? 'P2',
    tags: Array.isArray(offer.tags) ? offer.tags : [],
    framework: offer.framework ?? [],
    interconnect: offer.interconnect ?? '—',
    location: offer.location ?? offer.region ?? '—',
    sourceUrl: offer.sourceUrl ?? '#',
    source: offer.source ?? '种子数据',
    updatedAt: offer.updatedAt ?? new Date().toISOString()
  };
}

export function filterOffers(offers, filters = {}) {
  const query = (filters.query ?? '').trim().toLowerCase();
  return offers.filter((offer) => {
    const searchable = [offer.provider, offer.gpu, offer.region, offer.chip, ...offer.tags].join(' ').toLowerCase();
    const regionMatch = !filters.region || filters.region === '全部' || (filters.region === '国内' ? offer.region === '中国大陆' : offer.region !== '中国大陆');
    const chipMatch = !filters.chip || filters.chip === '全部' || offer.chip === filters.chip;
    const tagMatch = !filters.tag || filters.tag === '全部' || offer.tags.includes(filters.tag);
    const gpuMatch = !filters.gpu || filters.gpu === '全部' || offer.gpu === filters.gpu;
    const stockMatch = !filters.minStock || offer.stock >= Number(filters.minStock);
    const memoryMatch = !filters.minMemory || offer.memory >= Number(filters.minMemory);
    const gpuCountMatch = !filters.gpuCount || filters.gpuCount === '全部' || offer.gpuCount >= Number(filters.gpuCount);
    const interconnectMatch = !filters.interconnect || filters.interconnect === '全部' || offer.interconnect === filters.interconnect;
    const deploymentMatch = !filters.deployment || filters.deployment === '全部' || offer.tags.includes(filters.deployment);
    return (!query || searchable.includes(query)) && regionMatch && chipMatch && tagMatch && gpuMatch && stockMatch && memoryMatch && gpuCountMatch && interconnectMatch && deploymentMatch;
  });
}

export function sortOffers(offers, sort = 'price') {
  return [...offers].sort((a, b) => {
    if (sort === 'stock') return b.stock - a.stock;
    if (sort === 'priority') return a.priority.localeCompare(b.priority);
    const aPrice = Number.isFinite(a.hourly) ? a.hourly : Number.POSITIVE_INFINITY;
    const bPrice = Number.isFinite(b.hourly) ? b.hourly : Number.POSITIVE_INFINITY;
    return aPrice - bPrice || a.provider.localeCompare(b.provider);
  });
}

export function summarizeOffers(offers) {
  return {
    offers: offers.length,
    providers: new Set(offers.map((offer) => offer.provider)).size,
    domestic: offers.filter((offer) => offer.region === '中国大陆').length,
    overseas: offers.filter((offer) => offer.region !== '中国大陆').length,
    stock: offers.reduce((sum, offer) => sum + offer.stock, 0)
  };
}
