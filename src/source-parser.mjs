function cleanHtml(value = '') {
  return value.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#xA0;/gi, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function absoluteUrl(value, baseUrl) {
  try { return new URL(value, baseUrl).toString(); } catch { return value; }
}

export function parseRentGpuChina(html, baseUrl = 'https://rentgpu.link/china') {
  const updatedAt = html.match(/name=["']last-updated["']\s+content=["']([^"']+)/i)?.[1] ?? new Date().toISOString().slice(0, 10);
  const rssPath = html.match(/type=["']application\/rss\+xml["'][^>]+href=["']([^"']+)/i)?.[1] ?? 'feed.xml';
  const platformTable = html.match(/国内平台一览[\s\S]*?<table\b[^>]*>[\s\S]*?<\/table>/i)?.[0] ?? html;
  const rows = [...platformTable.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(1);
  const offers = rows.flatMap(([, row]) => {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((match) => match[1]);
    if (cells.length < 5) return [];
    const provider = cleanHtml(cells[0]);
    const platformPath = cells[0].match(/href=["']([^"']+)/i)?.[1];
    const availability = Number(cleanHtml(cells[1]).match(/\d+/)?.[0] ?? 0);
    const priceText = cleanHtml(cells[2]);
    const hourly = Number(priceText.match(/[¥￥]\s*([\d.]+)/)?.[1] ?? NaN);
    const gpu = priceText.match(/[·•]\s*([^·•]+)/)?.[1]?.trim() ?? '未知型号';
    const fetchedAt = cleanHtml(cells[3]);
    const status = /实时抓取/.test(cleanHtml(cells[4])) ? 'live' : 'reference';
    if (!provider || !Number.isFinite(hourly)) return [];
    return [{ provider, gpu, hourly, stock: availability, status, fetchedAt, source: 'rentgpu.link', sourceUrl: absoluteUrl(platformPath ?? baseUrl, baseUrl) }];
  });
  return { updatedAt, rssUrl: absoluteUrl(rssPath, baseUrl), offers };
}

function unescapeXml(value = '') { return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"'); }

export function parseRssItems(xml) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(([, item]) => {
    const read = (tag) => unescapeXml(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1] ?? '').trim();
    return { title: cleanHtml(read('title')), link: cleanHtml(read('link')), description: cleanHtml(read('description')), pubDate: cleanHtml(read('pubDate')) };
  });
}

export function mergeOffers(seedOffers, liveOffers) {
  const liveByKey = new Map(liveOffers.map((offer) => [`${offer.provider}::${offer.gpu}`, offer]));
  return seedOffers.map((seed) => ({ ...seed, ...(liveByKey.get(`${seed.provider}::${seed.gpu}`) ?? {}) }));
}
