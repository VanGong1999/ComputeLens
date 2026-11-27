export const number = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
// Legacy snapshots have no sourceKind; never infer direct collection from a URL.
export const sourceKindOf = offer => ['official-api','official-page'].includes(offer.sourceKind) ? offer.sourceKind : 'aggregate';
export function matchesGpuFamily(offer, family) {
  const families = {'4090': /4090(?!\d)/i, A100: /\bA100(?!\d)/i, '910B': /910B/i};
  return families[family]?.test(offer.gpu || '') ?? false;
}
export function estimateCost(offer, hours, cards = 1) {
  const price = number(offer.hourly);
  if (price === null || price < 0 || !Number.isFinite(hours) || !Number.isFinite(cards) || hours < 0 || cards < 1 || !Number.isInteger(cards)) return null;
  if (offer.priceBasis !== 'per-gpu-hour') return null;
  const minimum = number(offer.minGpuCount);
  if (minimum > 1 && (!Number.isInteger(minimum) || cards % minimum !== 0)) return null;
  return Math.round(price * hours * cards * 100) / 100;
}
export function selectOffers(offers, filters = {}, favorites = []) {
  return offers.filter(o => {
    const q = (filters.query || '').toLowerCase();
    if (q && ![o.provider,o.gpu,o.location,o.notes,...(o.tags||[])].join(' ').toLowerCase().includes(q)) return false;
    if (filters.region && filters.region !== '全部' && (filters.region === '国内') !== /中国|国内/.test(o.region)) return false;
    if (filters.chip && filters.chip !== '全部' && o.chip !== filters.chip) return false;
    if (filters.gpu && filters.gpu !== '全部' && o.gpu !== filters.gpu) return false;
    if (filters.favorites && !favorites.includes(o.id)) return false;
    if (filters.priceType && filters.priceType !== '全部' && o.priceType !== filters.priceType) return false;
    const sourceFilter = ({'官方直采':'official','聚合补缺':'aggregate'})[filters.sourceKind] || filters.sourceKind;
    if (sourceFilter && sourceFilter !== '全部' && (sourceFilter === 'official' ? sourceKindOf(o) === 'aggregate' : sourceKindOf(o) !== sourceFilter)) return false;
    for (const [key,field] of [['memory','memory'],['cards','gpuCount'],['cpu','cpu'],['ram','ram'],['disk','disk']]) {
      if (Number(filters[key]) > 0 && (number(o[field]) === null || number(o[field]) < Number(filters[key]))) return false;
    }
    for (const [key,field] of [['budget','hourly'],['monthly','monthly']]) {
      if (filters[key] !== '' && filters[key] != null && (number(o[field]) === null || number(o[field]) > Number(filters[key]))) return false;
    }
    if (filters.stock && !(number(o.stock)>0 || ['available','scarce'].includes(o.availability))) return false;
    for (const [key,value] of [['network',o.interconnect],['software',[...(o.framework||[]),o.driver,o.cuda,o.cann].join(' ')],['deployment',o.deployment]]) {
      if (filters[key] && filters[key] !== '全部' && !String(value||'').toLowerCase().includes(filters[key].toLowerCase())) return false;
    }
    if (filters.multi && o.multiNode !== true) return false;
    return true;
  }).sort((a,b) => {
    const field = filters.sort === 'monthly' ? 'monthly' : filters.sort === 'memory' ? 'memory' : 'hourly';
    const av=number(a[field]),bv=number(b[field]);
    if(av===null)return bv===null?0:1;if(bv===null)return -1;
    return (filters.sort === 'memory' ? bv-av : av-bv) || a.provider.localeCompare(b.provider);
  });
}
export function safeUrl(value) { try {const u=new URL(value); return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;} }
export function csvExport(rows) {
  const fields=['provider','gpu','variant','memory','gpuCount','minGpuCount','hourly','monthly','currency','priceType','priceBasis','availability','notes','sourceKind','source','fallbackReason','collectedAt','updatedAt','originalHourly','originalCurrency','exchangeRate','exchangeRateDate','officialStatus','providerUrl','sourceUrl'];
  const cell=v=>{const value=String(v??'');return '"'+((/^[\s\u0000-\u001f]*[=+@-]/.test(value)||/^[\t\r\n]/.test(value)?"'":'')+value).replaceAll('"','""')+'"';};
  return '\ufeff'+[fields,...rows.map(o=>fields.map(k=>k==='sourceKind'?sourceKindOf(o):o[k]))].map(row=>row.map(cell).join(',')).join('\r\n');
}
