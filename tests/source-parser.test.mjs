import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRentGpuChina, parseRssItems, mergeOffers } from '../src/source-parser.mjs';

const sample = `
<meta name="last-updated" content="2026-11-27">
<link rel="alternate" type="application/rss+xml" title="GPU 算力雷达 RSS" href="feed.xml">
<table><tr><th>平台</th><th>在架卡型</th><th>当前最低</th><th>最近抓取</th><th>状态</th></tr>
<tr><td><a href="platform/autodl"><b>AutoDL</b></a></td><td>11</td><td><b>¥1.39</b><span> /时 · RTX 3090</span></td><td>2026-11-27 18:00</td><td><span>实时抓取</span></td></tr>
<tr><td><a href="platform/chenjian"><b>晨涧云</b></a></td><td>3</td><td><b>¥0.83</b><span> /时 · RTX 3090</span></td><td>2026-11-27 18:00</td><td><span>实时抓取</span></td></tr></table>`;

test('parses public rentgpu platform rows into normalized offers', () => {
  const result = parseRentGpuChina(sample, 'https://rentgpu.link/china');
  assert.equal(result.updatedAt, '2026-11-27');
  assert.equal(result.rssUrl, 'https://rentgpu.link/feed.xml');
  assert.deepEqual(result.offers.map((offer) => [offer.provider, offer.hourly, offer.gpu, offer.status]), [
    ['AutoDL', 1.39, 'RTX 3090', 'live'],
    ['晨涧云', 0.83, 'RTX 3090', 'live']
  ]);
});

test('parses RSS titles and descriptions without requiring a third-party XML package', () => {
  const rss = '<rss><channel><item><title>RTX 4090 降价</title><link>https://example.com/a</link><description>AutoDL ¥1.20/时</description><pubDate>Fri, 27 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>';
  assert.deepEqual(parseRssItems(rss), [{ title: 'RTX 4090 降价', link: 'https://example.com/a', description: 'AutoDL ¥1.20/时', pubDate: 'Fri, 27 Nov 2026 10:00:00 GMT' }]);
});

test('merges live offers over seed offers by provider and GPU', () => {
  const merged = mergeOffers([
    { id: 'autodl-4090', provider: 'AutoDL', gpu: 'RTX 4090', hourly: 2, source: 'seed' },
    { id: 'other', provider: 'Other', gpu: 'A100', hourly: 3, source: 'seed' }
  ], [{ provider: 'AutoDL', gpu: 'RTX 4090', hourly: 1.2, source: 'rentgpu' }]);
  assert.deepEqual(merged.map((offer) => [offer.provider, offer.hourly, offer.source]), [['AutoDL', 1.2, 'rentgpu'], ['Other', 3, 'seed']]);
});
