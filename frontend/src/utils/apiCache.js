const CACHE_PREFIX = 'loopra_api_cache_v1:';
const MAX_CACHE_ENTRIES = 40;

/**
 * Reads a cached API payload from localStorage.
 * Returns `{ data, isStale, ageMs }` or `null` if missing/corrupt.
 */
export const getCachedApi = (key, ttlMs = 15 * 60 * 1000, maxStaleMs = 24 * 60 * 60 * 1000) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number' || parsed.data === undefined) return null;
    const ageMs = Date.now() - parsed.ts;
    if (ageMs > maxStaleMs) {
      localStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }
    return {
      data: parsed.data,
      isStale: ageMs > ttlMs,
      ageMs,
    };
  } catch {
    return null;
  }
};

/**
 * Saves an API payload to localStorage with LRU-style eviction if entry count exceeds cap.
 */
export const setCachedApi = (key, data) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  const fullKey = `${CACHE_PREFIX}${key}`;
  const serialized = JSON.stringify({ ts: Date.now(), data });
  try {
    // Evict oldest cache entries if cap exceeded
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    if (keys.length >= MAX_CACHE_ENTRIES) {
      let oldestKey = null;
      let oldestTs = Infinity;
      for (const k of keys) {
        try {
          const item = JSON.parse(localStorage.getItem(k) || '{}');
          if ((item.ts || 0) < oldestTs) {
            oldestTs = item.ts || 0;
            oldestKey = k;
          }
        } catch {
          oldestKey = k;
          break;
        }
      }
      if (oldestKey) localStorage.removeItem(oldestKey);
    }
    localStorage.setItem(fullKey, serialized);
  } catch {
    // On QuotaExceededError, clear only loopra API cache keys and retry once
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX)) localStorage.removeItem(k);
      }
      localStorage.setItem(fullKey, serialized);
    } catch {
      // Ignore if storage is disabled
    }
  }
};
