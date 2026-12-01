import test from 'node:test';
import assert from 'node:assert/strict';
import { collectPages } from '../../shared/collectPages.js';

for (const total of [0, 1, 100, 101, 1000, 1001, 4000]) {
  test(`collects all ${total} records across pages`, async () => {
    const rows = Array.from({ length: total }, (_, id) => ({ id }));
    const result = await collectPages(async (offset, limit) => ({
      items: rows.slice(offset, offset + limit), total
    }));
    assert.deepEqual(result, rows);
  });
}

test('continues when the server returns smaller pages', async () => {
  const rows = Array.from({ length: 205 }, (_, id) => ({ id }));
  const result = await collectPages(async offset => ({
    items: rows.slice(offset, offset + 40), total: rows.length
  }));
  assert.deepEqual(result, rows);
});

test('rejects partial results on count drift, duplicate IDs or no progress', async () => {
  await assert.rejects(collectPages(async offset => ({
    items: [{ id: offset }], total: offset ? 3 : 2
  })), /changed/);
  await assert.rejects(collectPages(async () => ({
    items: [{ id: 1 }], total: 2
  })), /changed/);
  await assert.rejects(collectPages(async () => ({
    items: [], total: 2
  })), /Incomplete/);
});

test('API collector requests subsequent offsets and rejects HTTP failures', async () => {
  const { fetchAllPages } = await import('../../services/fetchAllPages.js');
  const originalFetch = globalThis.fetch;
  const offsets = [];
  const rows = Array.from({ length: 101 }, (_, id) => ({ id }));
  try {
    globalThis.fetch = async url => {
      const params = new URL(url, 'https://example.test').searchParams;
      const offset = Number(params.get('offset'));
      const limit = Number(params.get('limit'));
      offsets.push(offset);
      return { ok: true, json: async () => ({ success: true, data: rows.slice(offset, offset + limit), total: rows.length }) };
    };
    assert.deepEqual(await fetchAllPages('/api/customer-files', 'data'), rows);
    assert.deepEqual(offsets, [0, 100]);
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(fetchAllPages('/api/customer-files', 'data'), /503/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('analytics never invent capacity, contract value or conversion for missing inputs', async () => {
  const { calculateOverallBusinessMetrics } = await import('../performanceAnalytics.js');
  const files = [{ id: 'F1' }];
  const quotes = [{ id: 'Q1' }];
  const metrics = calculateOverallBusinessMetrics(quotes, files, [], []);
  assert.equal(metrics.totalFilesCapacityKw, 0);
  assert.equal(metrics.totalQuotesCapacityKw, 0);
  assert.equal(metrics.totalContractValue, 0);
  assert.equal(metrics.totalQuotedValue, 0);
  assert.equal(calculateOverallBusinessMetrics([], files, [], []).overallConversionRate, 0);
});
