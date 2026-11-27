import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {readFile,readdir} from 'node:fs/promises';
test('published pages contain a usable initial snapshot and versioned local assets',async()=>{
 execFileSync(process.execPath,['scripts/build.mjs'],{cwd:new URL('../',import.meta.url),stdio:'pipe'});
 const root=new URL('../dist/',import.meta.url),pages=(await readdir(root)).filter(n=>n.endsWith('.html'));
 assert.equal(pages.length,14);
 for(const page of pages){const html=await readFile(new URL(page,root),'utf8');const asset=html.match(/type="module" src="(assets\/app\.[a-f0-9]{12}\.js)"/)?.[1];assert.ok(asset,page);const js=await readFile(new URL(asset,root),'utf8');assert.ok(!js.includes('bindFilters()'));const bootstrap=JSON.parse(html.match(/id="bootstrap" type="application\/json">([\s\S]*?)<\/script>/)[1]);assert.equal(bootstrap.schemaVersion,3);assert.ok(!html.includes('src="app.js"'));}
 const index=await readFile(new URL('index.html',root),'utf8');assert.ok(index.includes('class="offer"'));assert.ok(index.includes('平台官网'));assert.ok(!index.includes('正在加载完整目录，无需搜索。'));
 assert.ok(index.indexOf("window.addEventListener('error'")<index.indexOf('rel="stylesheet"'),'recovery must listen before CSS can fail');
 for(const text of ['id="sourceKind"','官方直采报价','聚合补缺报价','直采平台','官方优先','rentgpu.link','GPU价网','本站采集时间'])assert.ok(index.includes(text),text);
 const {sourceCoverage}=await import('../src/presentation.mjs');
 const site=JSON.parse(await readFile(new URL('data/site.json',root),'utf8'));
 const catalog=JSON.parse(await readFile(new URL('../data/catalog.json',import.meta.url),'utf8'));
 for(const [key,value] of Object.entries(sourceCoverage(site.catalog.offers)))assert.equal(site.catalog.meta.coverage[key],value,key);
 assert.deepEqual(site.catalog.meta.sourceHealth,catalog.meta.sourceHealth||[]);
 const providers=await readFile(new URL('providers.html',root),'utf8');assert.ok(providers.includes('报价检查时间'));assert.ok(providers.includes('报价采集状态'));
 const calculator=await readFile(new URL('calculator.html',root),'utf8');for(const label of ['GPU单价','存储保留天数','整机起租','calcResult','calcExport'])assert.ok(calculator.includes(label),label);
 const recommend=await readFile(new URL('recommend.html',root),'utf8');for(const label of ['模型参数规模','recResults','recContext'])assert.ok(recommend.includes(label),label);
 const inventory=await readFile(new URL('inventory.html',root),'utf8');for(const label of ['官方实时 API','invRefresh','invAlert'])assert.ok(inventory.includes(label),label);
 const toolbox=JSON.parse(await readFile(new URL('data/toolbox.json',root),'utf8'));
 assert.ok(toolbox.links.length>=20);assert.ok(toolbox.commands.length>=20);
 const tools=await readFile(new URL('tools.html',root),'utf8');for(const word of ['vLLM','SGLang','toolQuery'])assert.ok(tools.includes(word));
 const commands=await readFile(new URL('commands.html',root),'utf8');for(const word of ['.codex','.cursor-server','rm -ri','data-copy-command'])assert.ok(commands.includes(word));
 const assets=await readdir(new URL('assets/',root));for(const file of assets.filter(f=>/\.(js|mjs)$/.test(f))){const text=await readFile(new URL('assets/'+file,root),'utf8');for(const match of text.matchAll(/from\s*['"]\.\/([^'"]+)['"]/g))assert.ok(assets.includes(match[1]),file+' dependency '+match[1]);}
});
test('command and tool cards render inert escaped text and reject script links',async()=>{
 const {commandCards,toolCards}=await import('../src/utility-pages.mjs');
 const html=commandCards([{id:'check',title:'<script>bad()</script>',command:'echo "<script>"',risk:'read',sources:[]}]);
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));
 assert.ok(!toolCards([{title:'bad',url:'javascript:alert(1)',tags:[]}]).includes('href="javascript:'));
});
test('snapshot cards retain source evidence, independent timestamps and native pricing',async()=>{
 const {snapshotCard}=await import('../src/presentation.mjs');
 const offer={provider:'Example',gpu:'A100',hourly:14.5,sourceKind:'official-api',source:'官方报价 API',sourceUrl:'https://example.com/api/prices',providerUrl:'https://example.com/',updatedAt:'2026-11-27T10:00:00Z',collectedAt:'2026-11-28T01:00:00Z',originalHourly:2,originalCurrency:'USD',exchangeRate:7.25,exchangeRateDate:'2026-11-27'};
 const html=snapshotCard(offer);
 for(const text of ['官方接口直采','官方报价观测时间','本站采集时间','原币报价','USD','2','7.25','2026-11-27','https://example.com/api/prices','https://example.com/'])assert.ok(html.includes(text),text);
 const aggregate=snapshotCard({...offer,sourceKind:'aggregate',fallbackReason:'官方限流 <script>bad()</script>'});
 assert.ok(aggregate.includes('聚合补缺'));assert.ok(aggregate.includes('上游原始报价时间'));assert.ok(aggregate.includes('官方限流 &lt;script&gt;'));assert.ok(!aggregate.includes('<script>'));
 const legacy=snapshotCard({provider:'Old',gpu:'4090',hourly:1,updatedAt:offer.updatedAt,sourceUrl:'https://aggregate.example/'});
 assert.ok(legacy.includes('聚合补缺'));assert.ok(legacy.includes('本站采集时间：时间未披露'));assert.ok(legacy.includes('原币报价未披露'));assert.ok(!legacy.includes('>平台官网 ↗</a>'));
});
test('coverage counts direct offers and distinct providers from actual rows',async()=>{
 const presentation=await import('../src/presentation.mjs');
 assert.equal(typeof presentation.sourceCoverage,'function');
 assert.deepEqual(presentation.sourceCoverage([{provider:'A',sourceKind:'official-api'},{provider:'A',sourceKind:'official-page'},{provider:'B',sourceKind:'aggregate'},{provider:'C'}]),{officialOffers:2,aggregateOffers:2,directProviders:1,staleOfficialOffers:0});
});

test('source labels and directory status keep legacy and unavailable values honest',async()=>{
 const {sourceLabel,platformPricingStatus,originalPricing}=await import('../src/presentation.mjs');
 assert.equal(sourceLabel({sourceKind:'official-api'}),'官方接口直采');
 assert.equal(sourceLabel({sourceKind:'official-page'}),'官方页面直采');
 for(const offer of [{},{sourceKind:'aggregate'},{sourceKind:'unknown'}])assert.equal(sourceLabel(offer),'聚合补缺');
 const status=platformPricingStatus({pricingStatus:{officialOffers:0,aggregateOffers:12,status:'blocked',checkedAt:'2026-11-28T01:00:00Z',reason:'限流 <script>'}});
 for(const text of ['<dd>0</dd>','<dd>12</dd>','blocked','限流 &lt;script&gt;','2026/11/28'])assert.ok(status.includes(text),text);
 assert.ok(!status.includes('<script>'));assert.ok(platformPricingStatus({}).includes('时间未披露'));assert.ok(!platformPricingStatus({}).includes('<dd>0</dd>'));
 assert.equal(originalPricing({originalHourly:0,originalCurrency:'CNY'}),'原币报价：0 CNY/卡时；无需汇率折算');
 assert.ok(originalPricing({originalHourly:2,originalCurrency:'EUR'}).includes('折算汇率未披露'));
 assert.ok(originalPricing({originalHourly:null,originalCurrency:'USD'}).includes('原币报价未披露'));
});

test('historical direct offers are labelled and excluded from fresh source coverage',async()=>{
 const {sourceCoverage,sourceBadge,sourceRows,sourceSummary}=await import('../src/presentation.mjs');
 const stale={provider:'Historical',sourceKind:'official-page',status:'stale',fallbackReason:'本轮官方价格获取失败，保留历史直采值与原始采集时间',collectedAt:'2026-11-20T00:00:00Z',updatedAt:'2026-11-19T00:00:00Z'};
 assert.deepEqual(sourceCoverage([{provider:'Current',sourceKind:'official-api'},stale,{provider:'Fallback',sourceKind:'aggregate'},{provider:'Legacy'}]),{officialOffers:1,aggregateOffers:2,directProviders:1,staleOfficialOffers:1});
 assert.ok(sourceBadge(stale).includes('历史直采'));assert.ok(sourceSummary(stale).includes(stale.fallbackReason));
 assert.ok(sourceRows(stale).some(([label,value])=>label==='历史直采保留原因'&&value===stale.fallbackReason));
 const malicious=sourceSummary({...stale,source:'<img src=x onerror=alert(1)>',fallbackReason:'<script>bad()</script>',originalHourly:2,originalCurrency:'USD',exchangeRate:7.2,exchangeRateDate:'<img src=x>'});
 assert.ok(!malicious.includes('<img'));assert.ok(!malicious.includes('<script>'));assert.ok(malicious.includes('&lt;img'));
});
test('cards disclose explicit instance bundles without inventing legacy constraints',async()=>{
 const {snapshotCard,sourceSummary}=await import('../src/presentation.mjs');
 const offer={gpu:'H100',provider:'Demo',hourly:2.5,gpuCount:8,minGpuCount:8,sourceKind:'official-api'};
 assert.ok(snapshotCard(offer).includes('8卡整机起租'));
 assert.ok(sourceSummary({...offer,minGpuCount:4}).includes('4卡整机起租'));
 for(const minGpuCount of [undefined,null,1])assert.ok(!snapshotCard({...offer,minGpuCount}).includes('卡整机起租'));
});
