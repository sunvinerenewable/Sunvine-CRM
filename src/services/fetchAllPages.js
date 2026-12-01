import { portalFetch } from './sessionTransport.js';
import { collectPages } from '../shared/collectPages.js';
import { getSessionToken } from './authService.js';

export function fetchAllPages(url, key, pageSize = 100) {
  const token = getSessionToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return collectPages(async (offset, limit) => {
    const separator = url.includes('?') ? '&' : '?';
    if (getSessionToken() !== token) throw new Error('Session changed during loading.');
    const response = await portalFetch(`${url}${separator}limit=${limit}&offset=${offset}`, {
      headers,
      credentials: 'include'
    });
    if (!response.ok) throw new Error(`Unable to load records (HTTP ${response.status}).`);
    const body = await response.json();
    if (getSessionToken() !== token) throw new Error('Session changed during loading.');
    if (!body.success) throw new Error('Unable to load records.');
    return { items: body[key], total: body.total };
  }, pageSize);
}
