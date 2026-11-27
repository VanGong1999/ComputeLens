import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { finalizeIngestion, parseFeed, parseRentPrices, parseDirectory, parsePlatformPage, inspectHomepage, fetchResource, mapLimit, runIngestion } from '../src/ingestion.mjs';
const feed = { meta: { fetched_at: '2026-11-27T12:00:00Z' }, gpus: [], citation: { license: 'CC BY 4.0', source_url: 'https://rentgpu.link' }, offers: [
  { platform: 'autodl', gpu_model: 'RTX 4090', price_hour_cny: 1.98, price_type: 'ondemand', stock: 'available', billing_notes: '空闲卡 50', src: 'crawler', fetched_at: '2026-11-26T22:00:00+08:00', data_status: 'live', platform_region: '中国', gpu_spec: { vram_gb: 24, interconnect: 'PCIe' } },
  { platform: 'autodl', gpu_model: 'RTX 4090', price_hour_cny: 0, price_type: 'spot', stock: 'scarce', src: 'seed', data_status: 'stale' }
] };
const platformHtml = `<script type="application/ld+json">{"@type":"WebPage","dateModified":"2026-11-27T10:17:04Z"}</script><main><h1>AutoDL 价格</h1><a href="https://www.autodl.com/">去官网</a><p>按量价</p><a class="row platform-offer-grid" href="/platform/autodl/rtx-4090"><span class="name">RTX 4090 <span class="dim">24GB</span><span class="note">会员 95 折</span></span><span>¥1.88</span><span class="month-col">¥1,354</span><span class="stock-col">—</span></a></main>`;

test('rent API preserves provenance, variants and timestamps without inventing configuration or stock counts', () => {
  assert.equal(typeof parseRentPrices, 'function');
  const result = parseRentPrices(feed, new Map([['autodl', { name: 'AutoDL', url: 'https://www.autodl.com/', priority: 'P0' }]]));
  assert.equal(result.offers.length, 2);
  const [a,b] = result.offers;
  assert.equal(a.updatedAt, '2026-11-26T22:00:00+08:00');
  assert.equal(a.stock, null); assert.equal(a.availability, 'available');
  assert.equal(a.gpuCount, null); assert.equal(a.monthly, null); assert.equal(a.framework, null);
  assert.match(a.notes,/芯片规格.*非已核验/); assert.equal(a.memory,24); assert.equal(a.interconnect,null); assert.equal(a.gpuInterconnect,'PCIe'); assert.equal(a.location,null);
  assert.equal(a.currency,'CNY'); assert.equal(a.priceBasis,'per-gpu-hour');
  assert.equal(b.hourly,0); assert.equal(b.updatedAt,null); assert.equal(b.status,'stale');
  assert.notEqual(a.id,b.id); assert.equal(result.citation.license,'CC BY 4.0');
  assert.match(b.notes,/seed/);
});

test('malformed numbers never become free offers and upstream shape changes are rejected', () => {
  assert.equal(typeof parseRentPrices,'function');
  for (const price of [null,'',false,-1,'1.2元',{},Infinity]) {
    const r=parseRentPrices({...feed,offers:[{...feed.offers[0],price_hour_cny:price}]});
    assert.equal(r.offers.length,0); assert.equal(r.errors.length,1);
  }
  assert.throws(()=>parseRentPrices({totals:{offers:1683},gpus:[]}),/offers/);
});

test('directory counts are not stock or offers and links are not guessed', () => {
  assert.equal(typeof parseDirectory,'function');
  const rows=parseDirectory(`<a class="row platform-grid" data-cn="1" data-gl="0" href="/platform/autodl"><span class="cell-text">AutoDL</span><span>12</span><span>¥1.88</span></a>`, 'https://gpuprice.cn/platforms');
  assert.deepEqual(rows,[{slug:'autodl',name:'AutoDL',region:'国内',pageUrl:'https://gpuprice.cn/platform/autodl'}]);
});

test('platform offer parsing ignores 720-hour estimates, retains discount notes and labels secondhand evidence', () => {
  assert.equal(typeof parsePlatformPage,'function');
  const r=parsePlatformPage(platformHtml,'https://gpuprice.cn/platform/autodl',{name:'AutoDL',region:'国内',priceBasis:'per-gpu-hour'});
  assert.equal(r.url,'https://www.autodl.com/');
  assert.equal(r.offers.length,1);const o=r.offers[0];
  assert.equal(o.hourly,1.88); assert.equal(o.monthly,null);assert.equal(o.stock,null);
  assert.equal(o.gpuCount,null);assert.equal(o.memory,24);assert.equal(o.gpu,'RTX 4090 24GB');
  assert.equal(o.source,'gpuprice.cn (secondhand)'); assert.equal(o.updatedAt,null);
  assert.match(o.notes,/会员 95 折/);assert.match(o.notes,/2026-11-27T10:17:04Z/);
});

test('homepage extracts metadata and safe discovered links regardless of attribute order', () => {
  assert.equal(typeof inspectHomepage,'function');
  const r=inspectHomepage(`<title>GPU &amp; NPU</title><meta content='Compute &amp; train' name=description><link href='/news.atom' type='application/atom+xml' rel=alternate><a href='/pricing'>价格</a><a href='https://docs.example.com/offers'>优惠</a><a href='javascript:alert(1)'>pricing</a>`, 'https://example.com/');
  assert.equal(r.title,'GPU & NPU');assert.equal(r.description,'Compute & train');
  assert.equal(r.pricingUrl,'https://example.com/pricing');assert.equal(r.promoUrl,'https://docs.example.com/offers');assert.equal(r.rssUrl,'https://example.com/news.atom');
});

test('network bounds include stalled response bodies, HTTP errors and oversized data', async t => {
  assert.equal(typeof fetchResource,'function');
  const server=createServer((req,res)=>{if(req.url==='/stall'){res.writeHead(200);res.write('partial');}else if(req.url==='/big')res.end('x'.repeat(4096));else {res.writeHead(503);res.end('unavailable');}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const base=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetchResource(base+'/stall',{timeoutMs:80})).status,'timeout');
  assert.equal((await fetchResource(base+'/bad')).status,'http-503');
  assert.equal((await fetchResource(base+'/big',{maxBytes:100})).status,'too-large');
});

test('bounded worker pool never exceeds concurrency and preserves ordering', async()=>{
  assert.equal(typeof mapLimit,'function');let active=0,max=0;
  const results=await mapLimit([1,2,3,4,5],2,async n=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return n*2;});
  assert.equal(max,2);assert.deepEqual(results,[2,4,6,8,10]);
});

test('failed refresh records failures and never revives invented seeds or retimestamps verified offers', async()=>{
  assert.equal(typeof runIngestion,'function');
  const previous={meta:{ingestionVersion:2},offers:[{id:'verified',provider:'AutoDL',source:'rentgpu.link',updatedAt:'2026-10-01T00:00:00Z',status:'live'},{id:'invented',source:'seed'}]};
  const {catalog,platforms}=await runIngestion({previous,registry:[{name:'未知平台',url:'https://guessed.invalid'}],plan:'GPU 租赁\tAutoDL\tP0',fetchImpl:async()=>new Response('unavailable',{status:503}),includeSupplemental:false});
  assert.equal(catalog.offers.length,1);assert.equal(catalog.offers[0].updatedAt,'2026-10-01T00:00:00Z');assert.equal(catalog.offers[0].status,'stale');
  assert.ok(catalog.meta.errors.length>=3);assert.equal(catalog.marketSummary,null);
  assert.equal(platforms.find(p=>p.name==='未知平台').url,'https://guessed.invalid/'); assert.equal(platforms.find(p=>p.name==='未知平台').urlStatus,'stale');
  assert.ok(platforms.find(p=>p.name==='AutoDL'));
});

test('platform prices with unknown or instance billing basis are not labelled per-card',()=>{
  assert.equal(parsePlatformPage(platformHtml,'https://gpuprice.cn/platform/autodl',{name:'AutoDL'}).offers.length,0);
  assert.equal(parsePlatformPage(platformHtml,'https://gpuprice.cn/platform/autodl',{name:'AutoDL',priceBasis:'per-instance-hour'}).offers.length,0);
});

test('successful crawl applies knowledge URLs before homepage attempts, separates summary totals and parses discovered Atom',async()=>{
  const directory=`<a class="row platform-grid" data-cn="1" href="/platform/autodl"><span class="cell-text">AutoDL</span><span>9999</span></a>`;
  const resources=new Map([
    ['https://rentgpu.link/api/prices',JSON.stringify(feed)],
    ['https://rentgpu.link/', '<title>Radar</title>'],
    ['https://gpuprice.cn/prices.json',JSON.stringify({unit:'人民币 / 单卡 / 小时（按量价）',totals:{offers:9999,pricedPlatforms:229},gpus:[],license:'注明出处'})],
    ['https://gpuprice.cn/platforms',directory],
    ['https://gpuprice.cn/platform/autodl',platformHtml],
    ['https://rentgpu.link/platform/autodl','<h1>AutoDL 怎么样？价格与评测</h1>'],
    ['https://www.autodl.com/','<title>AutoDL</title>'],
    ['https://correct.example/','<title>Correct</title><link rel="alternate" type="application/atom+xml" href="/feed.atom">'],
    ['https://correct.example/feed.atom','<feed><entry><title>GPU &amp; NPU</title><link href="/promo"/><summary>公开活动</summary><updated>2026-11-27T10:00:00Z</updated></entry></feed>']
  ]);
  const attempts=[];
  const result=await runIngestion({includeSupplemental:false,registry:[{name:'AutoDL',url:'https://wrong.invalid/'},{name:'智川云',url:'https://also-wrong.invalid'}],knowledge:{missingPlatforms:[{name:'智川云',url:'https://correct.example/',evidenceUrl:'https://docs.example/evidence'}]},fetchImpl:async url=>{attempts.push(url);return new Response(resources.get(url)??'',{status:resources.has(url)?200:404});}});
  assert.equal(result.catalog.offers.length,3);assert.equal(result.catalog.marketSummary.totals.offers,9999);
  assert.equal(result.platforms.find(p=>p.name==='智川云').url,'https://correct.example/');
  assert.equal(result.platforms.find(p=>p.name==='智川云').status,'online');
  assert.ok(attempts.includes('https://correct.example/'));assert.ok(!attempts.some(url=>url.includes('wrong.invalid')));
  assert.equal(result.catalog.meta.rssItems[0].title,'GPU & NPU');assert.equal(result.catalog.meta.rssItems[0].link,'https://correct.example/promo');
  assert.equal(result.catalog.offers[0].updatedAt,'2026-11-26T22:00:00+08:00');
  assert.equal(result.catalog.meta.sourceHealth.filter(h=>h.stage==='homepage').length,result.platforms.length);
  assert.equal(result.catalog.meta.directorySnapshot.entries.length,1);
  assert.equal(result.catalog.meta.directorySnapshot.entries[0].slug,'autodl');
});

test('GPU interconnect specifications never masquerade as an instance network',()=>{
  const offer=parseRentPrices(feed).offers[0];
  assert.equal(offer.interconnect,null);assert.equal(offer.gpuInterconnect,'PCIe');
  assert.equal(offer.cpu,null);assert.equal(offer.ram,null);assert.equal(offer.disk,null);
});

test('malformed or JSON-escaped titles do not capture the whole document as metadata',()=>{
  assert.equal(inspectHomepage('<title>GPU <body>'+ 'content '.repeat(2000),'https://example.com/').title,null);
});

test('versioned registry survives directory failure but legacy URLs remain untrusted',async()=>{
  const registry=[{name:'AutoDL',url:'https://known.example/',description:'Reviewed metadata',pricingUrl:'https://known.example/pricing'}];
  const fetchImpl=async()=>new Response('failed',{status:503});
  const result=await runIngestion({registry,previous:{meta:{ingestionVersion:2}},fetchImpl,includeSupplemental:false});
  assert.equal(result.platforms[0].url,'https://known.example/');assert.equal(result.platforms[0].description,'Reviewed metadata');
  assert.equal(result.platforms[0].urlStatus,'stale');assert.equal(result.platforms[0].status,'http-503');
  const legacy=await runIngestion({registry,previous:{meta:{}},fetchImpl,includeSupplemental:false});
  assert.equal(legacy.platforms[0].url,null);
});

test('failed platform page keeps attributed offers even when detail URL has a different route',async()=>{
  const directory='<a class="row platform-grid" data-cn="1" href="/platform/autodl"><span class="cell-text">AutoDL</span></a>';
  const previous={meta:{ingestionVersion:2},offers:[{id:'old',provider:'AutoDL',source:'gpuprice.cn (secondhand)',sourceUrl:'https://gpuprice.cn/gpu/rtx-4090',sourcePlatformUrl:'https://gpuprice.cn/platform/autodl',updatedAt:'2026-11-01T12:00:00Z',hourly:1.88}]};
  const result=await runIngestion({previous,includeSupplemental:false,fetchImpl:async url=>new Response(url==='https://gpuprice.cn/platforms'?directory:'failed',{status:url==='https://gpuprice.cn/platforms'?200:503})});
  assert.equal(result.catalog.offers.length,1);assert.equal(result.catalog.offers[0].status,'stale');assert.equal(result.catalog.offers[0].updatedAt,'2026-11-01T12:00:00Z');
});


test('RSS filters placeholder paths and sorts before retaining the newest 30 per source',()=>{
  const items=Array.from({length:40},(_,i)=>`<item><title>Item ${i}</title><link>https://news.example/item-${i}</link><pubDate>${new Date(Date.UTC(2026,9,1+i)).toUTCString()}</pubDate></item>`).join('');
  const bad='<item><title>Bad</title><link>https://news.example/blog/undefined/</link><pubDate>Fri, 27 Nov 2026 10:00:00 GMT</pubDate></item><item><title>Null</title><link>https://news.example/%6eull/</link></item>';
  const parsed=parseFeed(`<rss><channel>${items}${bad}</channel></rss>`,'https://news.example/feed.xml');
  assert.equal(parsed.length,30);assert.equal(parsed[0].title,'Item 39');assert.equal(parsed.at(-1).title,'Item 10');
  assert.ok(parsed.every(item=>!item.title.match(/Bad|Null/)));
});


test('verified aliases merge registry, providers and health without collapsing distinct services',()=>{
  const platforms=[{name:'Cloudrift',url:'https://cloudrift.ai/',status:'online',checkedAt:'2026-11-27T10:00:00Z',priority:'P1'},{name:'CloudRift',url:'https://www.cloudrift.ai/',status:'online',checkedAt:'2026-11-27T11:00:00Z',priority:'P1'},{name:'GPUTW',url:null,status:'unknown-url',priority:'P1'},{name:'GPUtw.ai',url:'https://gputw.ai/',status:'http-403',checkedAt:'2026-11-27T11:00:00Z',priority:'P1'},{name:'阿里云 PAI',url:'https://example.com/pai',status:'online',priority:'P1'},{name:'阿里云百炼',url:'https://example.com/bailian',status:'online',priority:'P1'}];
  const catalog={meta:{sourceHealth:platforms.map(p=>({...p,stage:'homepage'})),errors:[],rssItems:[],coverage:{}},offers:[{provider:'Cloudrift',source:'rentgpu.link',interconnect:'PCIe',updatedAt:'2026-11-26T10:00:00Z'},{provider:'CloudRift',source:'gpuprice.cn (secondhand)'}]};
  finalizeIngestion({catalog,platforms});
  assert.equal(platforms.length,4);assert.equal(catalog.meta.coverage.providersWithOffers,1);assert.equal(catalog.meta.coverage.unknownUrls,0);
  assert.equal(catalog.offers[0].provider,'CloudRift');assert.equal(catalog.offers[0].providerUrl,'https://www.cloudrift.ai/');
  assert.equal(catalog.offers[0].updatedAt,'2026-11-26T10:00:00Z');assert.equal(catalog.offers[0].interconnect,null);
  assert.equal(catalog.meta.sourceHealth.filter(h=>h.stage==='homepage').length,4);
  assert.equal(platforms.find(p=>p.name==='GPUtw.ai').status,'http-403');
});

test('generic GPU detail links do not collide across provider pages',()=>{
  const html=platformHtml.replace('/platform/autodl/rtx-4090','/gpu/rtx-4090');
  const a=parsePlatformPage(html,'https://gpuprice.cn/platform/a',{name:'A',priceBasis:'per-gpu-hour'}).offers[0];
  const b=parsePlatformPage(html,'https://gpuprice.cn/platform/b',{name:'B',priceBasis:'per-gpu-hour'}).offers[0];
  assert.notEqual(a.id,b.id);assert.equal(a.sourcePlatformUrl,'https://gpuprice.cn/platform/a');
});

test('snapshot normalization recovers legacy platform provenance from recorded detail fetches',()=>{
  const catalog={meta:{sourceHealth:[{name:'AIME GPU Cloud',stage:'directory-detail',url:'https://gpuprice.cn/platform/aime'}],errors:[],rssItems:[]},offers:[{provider:'AIME GPU Cloud',source:'gpuprice.cn (secondhand)',sourceUrl:'https://gpuprice.cn/gpu/a100-80g',updatedAt:null}]};
  finalizeIngestion({catalog,platforms:[]});
  assert.equal(catalog.offers[0].sourcePlatformUrl,'https://gpuprice.cn/platform/aime');assert.equal(catalog.offers[0].updatedAt,null);
});

// Live GPU价网 examples captured 2026-11-28: hourly price and commitment
// metadata occupy separate columns/notes. No exchange-rate or time conversion here.
const auditedPage = (note, pageKind = '按量价', price = '≈¥40.99') => `<main><h1>Example 价格</h1><a href="https://provider.example/">去官网</a><p class="lede">Example 今天读到 1 种显卡的${pageKind}，最低 ${price}/时。</p><div class="list"><a class="row platform-offer-grid" href="/platform/example/h100"><span class="name">H100 <span>80GB</span><span class="note">${note}</span></span><span>${price}</span><span class="month-col">¥29,513</span><span class="stock-col">—</span></a></div></main>`;
const parseAudited = (html, priceBasis = 'per-gpu-hour') => parsePlatformPage(html,'https://gpuprice.cn/platform/example',{name:'Example',priceBasis});

test('aggregate normalized whole-machine prices retain the upstream per-card price and explicit minimum bundle',()=>{
  for (const note of ['官网报 8 卡整机价，已折算成每卡','p5.48xlarge，美国东部，8 卡整机折算','整机 8 卡，已折算成每卡']) {
    const result=parseAudited(auditedPage(note));
    assert.equal(result.offers.length,1);const offer=result.offers[0];
    assert.equal(offer.hourly,40.99);assert.equal(offer.gpuCount,8);assert.equal(offer.minGpuCount,8);
    assert.equal(offer.priceBasis,'per-gpu-hour');assert.equal(offer.sourceKind,'aggregate');
    assert.equal(offer.monthly,null);assert.equal(offer.updatedAt,null);assert.match(offer.notes,/整机/);
  }
});

test('explicit per-card division and second-to-hour normalization do not require a second conversion',()=>{
  for (const note of ['整机价（含 CPU、内存）÷ 卡数，后付费（按量）','官网按每卡价列出，整机按每卡价×卡数','无服务器，按秒计费，已折算','按秒计费的无服务器算力，已折算成小时']) {
    const result=parseAudited(auditedPage(note));assert.equal(result.offers.length,1);
    assert.equal(result.offers[0].hourly,40.99);assert.equal(result.offers[0].gpuCount,null);
    assert.equal(result.offers[0].cpu,null);assert.equal(result.offers[0].ram,null);
  }
});

test('supplemental monthly price in on-demand row notes does not remove an explicitly on-demand quote',()=>{
  const result=parseAudited(auditedPage('14C 32G，包月 ¥1154.64','按量价','¥1.92'));
  assert.equal(result.offers.length,1);assert.equal(result.offers[0].hourly,1.92);
  assert.equal(result.offers[0].priceType,'ondemand');assert.equal(result.offers[0].monthly,null);
});

test('single-card memory specifications do not prove a whole-machine price is per card',()=>{
  const result=parseAudited(auditedPage('8卡整机价，单卡显存80GB'));
  assert.equal(result.offers.length,0);
  assert.equal(result.exclusions[0].reason,'unproven-unit');
});

test('negated price normalization cannot establish a per-card rate',()=>{
  for (const note of ['8卡整机价，尚未折算成每卡','8卡整机价，并非每卡价','按秒计费，未折算成小时']) {
    const result=parseAudited(auditedPage(note));
    assert.equal(result.offers.length,0,note);
    assert.equal(result.exclusions[0].reason,'unproven-unit');
  }
});

test('monthly conversions and unproven whole-machine rates remain explicit exclusions',()=>{
  for (const [note,kind,reason] of [
    ['包月 CNY 8,800（8 卡），已折算','包月价（已折算成每小时）','term-conversion'],
    ['按周 USD 336，已折算','包月价（已折算成每小时）','term-conversion'],
    ['整机月租 $472.47，已折算','包月价（已折算成每小时）','term-conversion'],
    ['包月 ¥1154.64','未说明的价格','term-conversion'],
    ['8 卡整机价','按量价','unproven-unit'],
    ['已折算','按量价','unproven-unit']
  ]) {const r=parseAudited(auditedPage(note,kind));assert.equal(r.offers.length,0);assert.equal(r.exclusions[0].reason,reason);}
  assert.equal(parseAudited(auditedPage('官网报 8 卡整机价，已折算成每卡'),null).offers.length,0);
});

test('no-public-price pages never attribute competitor recommendations to the viewed provider',()=>{
  const html='<main><h1>Daytona</h1><p class="lede">暂未读到 Daytona 的公开价格。</p><a class="row vs-grid" href="/gpu/h100"><span>H100</span><span>¥11.06</span><span>Shadeform</span></a></main>';
  const r=parseAudited(html);assert.equal(r.offers.length,0);assert.equal(r.priceAudit.candidateRows,0);assert.equal(r.priceAudit.pagePriceType,'no-public-price');
});

test('partial parser failure never overwrites a current quote with a stale version',async()=>{
  const good=auditedPage('官网报 8 卡整机价，已折算成每卡');
  const current=parseAudited(good).offers[0];
  const bad=good.replace('</main>','<a class="row platform-offer-grid" href="/platform/example/a100"><span class="name">A100</span><span>询价</span></a></main>');
  const previous={meta:{ingestionVersion:2},aggregateOffers:[{...current,hourly:99,updatedAt:'2026-11-01T00:00:00Z'}],offers:[{...current,hourly:99,updatedAt:'2026-11-01T00:00:00Z'}]};
  const bodies=new Map([['https://gpuprice.cn/platforms','<a class="row platform-grid" href="/platform/example"><span class="cell-text">Example</span></a>'],['https://gpuprice.cn/prices.json',JSON.stringify({unit:'人民币 / 单卡 / 小时（按量价）',totals:{offers:2},gpus:[]})],['https://gpuprice.cn/platform/example',bad]]);
  const r=await runIngestion({previous,includeSupplemental:false,fetchImpl:async url=>new Response(bodies.get(url)??'failed',{status:bodies.has(url)?200:503})});
  assert.equal(r.catalog.offers.find(o=>o.id===current.id).hourly,40.99);assert.equal(r.catalog.offers.find(o=>o.id===current.id).status,'reference');
});

test('aggregate outage can use the full saved aggregate snapshot after official-first merging',async()=>{
  const old={...parseAudited(auditedPage('')) .offers[0],updatedAt:'2026-11-01T00:00:00Z'};
  const r=await runIngestion({previous:{meta:{ingestionVersion:2},aggregateOffers:[old],offers:[]},includeSupplemental:false,fetchImpl:async()=>new Response('failed',{status:503})});
  assert.equal(r.catalog.offers.length,1);assert.equal(r.catalog.offers[0].updatedAt,'2026-11-01T00:00:00Z');assert.equal(r.catalog.offers[0].status,'stale');
});

test('empty malformed price row is reported without aborting other provider rows',()=>{
  const html=auditedPage('').replace('</main>','<a class="row platform-offer-grid" href="/platform/example/bad"></a></main>');
  const result=parseAudited(html);assert.equal(result.offers.length,1);assert.equal(result.errors.length,1);assert.equal(result.exclusions[0].reason,'invalid-row');
});
