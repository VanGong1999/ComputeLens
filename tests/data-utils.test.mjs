import test from 'node:test';
import assert from 'node:assert/strict';
import { filterOffers, sortOffers, summarizeOffers, normalizeOffer } from '../src/data-utils.mjs';

const offers = [
  normalizeOffer({ id: 'a', provider: 'AutoDL', region: '中国大陆', gpu: 'RTX 4090', memory: 24, gpuCount: 1, hourly: 1.2, monthly: 0, stock: 8, chip: 'nvidia', priority: 'P0', tags: ['消费级', '容器实例'] }),
  normalizeOffer({ id: 'b', provider: 'Gitee AI', region: '中国大陆', gpu: '昇腾 910B', memory: 64, gpuCount: 1, hourly: 4, monthly: 0, stock: 2, chip: 'ascend', priority: 'P1', tags: ['国产', 'NPU'] }),
  normalizeOffer({ id: 'c', provider: 'RunPod', region: '美国', gpu: 'A100', memory: 80, gpuCount: 1, hourly: 8.5, monthly: 0, stock: 4, chip: 'nvidia', priority: 'P1', tags: ['数据中心', '裸金属'], interconnect: 'InfiniBand' })
];

test('filters by GPU, region and minimum stock', () => {
  const result = filterOffers(offers, { query: '4090', region: '国内', minStock: 5 });
  assert.deepEqual(result.map((item) => item.id), ['a']);
});

test('sorts prices low to high and keeps missing prices last', () => {
  const result = sortOffers([...offers, normalizeOffer({ id: 'd', provider: 'Unknown', gpu: 'H100', hourly: null })], 'price');
  assert.deepEqual(result.map((item) => item.id), ['a', 'b', 'c', 'd']);
});

test('summarizes the active catalog', () => {
  assert.deepEqual(summarizeOffers(offers), { offers: 3, providers: 3, domestic: 2, overseas: 1, stock: 14 });
});

test('filters hardware and deployment capabilities', () => {
  const result = filterOffers(offers, { minMemory: 48, gpuCount: 1, interconnect: 'InfiniBand', deployment: '裸金属' });
  assert.deepEqual(result.map((item) => item.id), ['c']);
});
