const entries = new Map();
const DEFAULT_TTL_MS = 60 * 60 * 1000;

export const cacheManager = {
  get(key, fallback = null) {
    const entry = entries.get(key);
    if (!entry || Date.now() >= entry.expiresAt) return fallback;
    return entry.data;
  },
  set(key, data, ttlMs = DEFAULT_TTL_MS) {
    entries.set(key, { data, expiresAt: Date.now() + ttlMs });
  },
  isStale(key) {
    return !entries.has(key) || Date.now() >= entries.get(key).expiresAt;
  },
  remove(key) { entries.delete(key); },
  clear() { entries.clear(); }
};
