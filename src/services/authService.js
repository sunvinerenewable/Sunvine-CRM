import { portalFetch, getSessionToken, setSessionToken } from './sessionTransport.js';

/**
 * Enterprise Authentication Service
 *
 * Auth model: Custom JWT in HTTP-only cookie from /api/auth/login.
 * The browser-side Supabase client uses the ANON key for catalog reads
 * only. All sensitive operations go through /api with the JWT cookie.
 *
 * IMPORTANT: No Supabase Auth sessions (signIn/setSession) are used.
 * The anon key is intentionally public; security comes from RLS + API.
 */

// ── Client-side rate limit (supplemental; real rate limit is server-side) ──
const rateLimitCache = new Map();

function checkClientRateLimit(key, maxRequests = 10, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const record = rateLimitCache.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + windowMs;
    rateLimitCache.set(key, record);
  }
  if (record.count >= maxRequests) {
    const waitMins = Math.ceil((record.resetAt - now) / 60000);
    return { allowed: false, message: `Too many failed attempts. Try again in ${waitMins} minute(s).` };
  }
  return { allowed: true };
}

function recordClientFail(key, maxRequests = 10, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const record = rateLimitCache.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > record.resetAt) { record.count = 0; record.resetAt = now + windowMs; }
  record.count += 1;
  rateLimitCache.set(key, record);
}

function clearClientLimit(key) { rateLimitCache.delete(key); }

async function callLoginApi(payload) {
  try {
    const res = await portalFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'Authentication service unavailable.' };
    }
    const data = await res.json().catch(() => null);
    if (!data) return { ok: false, error: 'Invalid response from server.' };
    if (res.ok && data?.success) return { ok: true, data };
    if (res.status === 429) return { ok: false, isRateLimited: true, error: data?.error || 'Too many attempts.' };
    return { ok: false, error: data?.error || 'Authentication failed.' };
  } catch {
    return { ok: false, error: 'Authentication service unavailable. Please check your network connection.' };
  }
}

export { getSessionToken, setSessionToken } from './sessionTransport.js';

export const authService = {
  async logout() {
    const request = getSessionToken() ? portalFetch('/api/auth/logout', { method: 'POST' }) : Promise.resolve();
    setSessionToken(null);
    for (const key of ['sunvine_session_role', 'sunvine_session_user', 'sunvine_session_auth', 'sunvine_session_tab']) {
      try { sessionStorage.removeItem(key); } catch {}
    }
    try { await request; } catch { /* offline */ }
  },

  async verifySession() {
    try {
      const token = getSessionToken();
      if (!token) return { authenticated: false };
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await portalFetch('/api/auth/verify', { method: 'GET', headers, credentials: 'include' });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.authenticated && data?.user) return { authenticated: true, user: data.user };
      }
      if (res.status === 401 || res.status === 403) return { authenticated: false };
    } catch { /* network */ }
    return { authenticated: false, retryable: true };
  },

  async loginAdmin(identifier, password) {
    if (!identifier || !password) return { success: false, error: 'Identifier and password are required.' };
    const cleanIdentifier = String(identifier).trim();
    const rateKey = `admin_${cleanIdentifier}`;
    const rateCheck = checkClientRateLimit(rateKey);
    if (!rateCheck.allowed) return { success: false, error: rateCheck.message };

    const apiRes = await callLoginApi({ role: 'admin', identifier: cleanIdentifier, password });
    if (apiRes.ok && apiRes.data?.token) {
      clearClientLimit(rateKey);
      if (apiRes.data?.token) setSessionToken(apiRes.data.token);
      return { success: true, user: apiRes.data.user };
    }
    if (apiRes.isRateLimited) return { success: false, error: apiRes.error };
    recordClientFail(rateKey);
    return { success: false, error: apiRes.error };
  },

  async loginDealer(mobileNumber, password) {
    const cleanMobile = String(mobileNumber || '').replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) return { success: false, error: 'Enter a valid 10-digit mobile number.' };
    if (!/^[6-9]/.test(cleanMobile)) return { success: false, error: 'Mobile must start with 6, 7, 8, or 9.' };
    if (!password || !password.trim()) return { success: false, error: 'Password cannot be empty.' };
    const rateKey = `dealer_${cleanMobile}`;
    const rateCheck = checkClientRateLimit(rateKey);
    if (!rateCheck.allowed) return { success: false, error: rateCheck.message };

    const apiRes = await callLoginApi({ role: 'dealer', identifier: cleanMobile, password });
    if (apiRes.ok && apiRes.data?.token) {
      clearClientLimit(rateKey);
      if (apiRes.data?.token) setSessionToken(apiRes.data.token);
      return { success: true, dealer: apiRes.data.user };
    }
    if (apiRes.isRateLimited) return { success: false, error: apiRes.error };
    recordClientFail(rateKey);
    return { success: false, error: apiRes.error };
  },

  async loginStaff(mobileNumber, password, selectedRole = 'sales') {
    const cleanMobile = String(mobileNumber || '').replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) return { success: false, error: 'Enter a valid 10-digit mobile number.' };
    if (!password || !password.trim()) return { success: false, error: 'Password cannot be empty.' };
    const rateKey = `staff_${cleanMobile}`;
    const rateCheck = checkClientRateLimit(rateKey);
    if (!rateCheck.allowed) return { success: false, error: rateCheck.message };

    const apiRes = await callLoginApi({ role: 'staff', identifier: cleanMobile, password, staffRole: selectedRole });
    if (apiRes.ok && apiRes.data?.token) {
      clearClientLimit(rateKey);
      if (apiRes.data?.token) setSessionToken(apiRes.data.token);
      return { success: true, staff: apiRes.data.user };
    }
    if (apiRes.isRateLimited) return { success: false, error: apiRes.error };
    recordClientFail(rateKey);
    return { success: false, error: apiRes.error };
  },

  async updatePassword(userType, identifier, newPassword) {
    if (!newPassword || newPassword.length < 1) {
      return { success: false, error: 'Password cannot be empty.' };
    }

    try {
      const action = userType === 'dealer' ? 'update-dealer-credentials' : 'update-staff-credentials';
      const payload = userType === 'dealer'
        ? { dealerCode: identifier, password: newPassword }
        : { staffId: identifier, password: newPassword };

      const res = await portalFetch('/api/auth/manage-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action, payload })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) return { success: true };
      return { success: false, error: data?.error || 'Failed to update password.' };
    } catch (err) {
      return { success: false, error: 'Authentication service unavailable.' };
    }
  }
};
