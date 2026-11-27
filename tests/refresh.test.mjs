import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_REFRESH_MS, cacheBustedUrl } from '../src/refresh-config.mjs';

test('refreshes the catalog frequently without relying on user search', () => {
  assert.equal(AUTO_REFRESH_MS, 5 * 60 * 1000);
  assert.equal(cacheBustedUrl('./data/catalog.json', 123), './data/catalog.json?updated=123');
});
