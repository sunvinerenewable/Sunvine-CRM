import test from 'node:test';
import assert from 'node:assert/strict';
import { getSessionToken, setSessionToken, portalFetch } from '../../services/sessionTransport.js';
import { cacheManager } from '../cacheManager.js';

function storage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key)
  };
}

test('separate tab tokens and memory data lifecycle', async () => {
  const saved = { window: globalThis.window, sessionStorage: globalThis.sessionStorage, localStorage: globalThis.localStorage, fetch: globalThis.fetch };
  const tabA = storage();
  const tabB = storage();
  try {
    globalThis.window = {};
    globalThis.localStorage = storage();
    globalThis.sessionStorage = tabA;
    setSessionToken('tab-a');
    globalThis.sessionStorage = tabB;
    assert.equal(getSessionToken(), null);
    setSessionToken('tab-b');
    globalThis.fetch = async (url, options) => ({ url, options });
    const request = await portalFetch('/api/customer-files');
    assert.equal(request.options.credentials, 'omit');
    assert.equal(new Headers(request.options.headers).get('authorization'), 'Bearer tab-b');
    const publicRequest = await portalFetch('/api/quotations?action=public');
    assert.equal(new Headers(publicRequest.options.headers).has('authorization'), false);
    setSessionToken(null);
    globalThis.sessionStorage = tabA;
    assert.equal(getSessionToken(), 'tab-a');
    cacheManager.set('customer_files', [{ id: '1' }]);
    cacheManager.clear();
    assert.equal(cacheManager.get('customer_files'), null);
  } finally {
    Object.assign(globalThis, saved);
  }
});
