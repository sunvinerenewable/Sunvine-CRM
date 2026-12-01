const TOKEN_KEY = 'sunvine_session_token';

export function getSessionToken() {
  try { return typeof window === 'undefined' ? null : sessionStorage.getItem(TOKEN_KEY); }
  catch { return null; }
}

export function setSessionToken(token) {
  if (typeof window === 'undefined') return;
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
}

export function portalFetch(url, options = {}) {
  if (typeof url !== 'string' || !url.startsWith('/api/')) {
    throw new Error('Expected a relative application API URL.');
  }
  const headers = new Headers(options.headers);
  headers.delete('Authorization');
  const publicRequest = url === '/api/auth/login' ||
    url.startsWith('/api/quotations?action=public');
  const token = getSessionToken();
  if (token && !publicRequest) headers.set('Authorization', 'Bearer ' + token);
  return globalThis.fetch(url, { ...options, headers: Object.fromEntries(headers.entries()), credentials: 'omit' });
}
