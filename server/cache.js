// Small cache for outside APIs:
// - answers are reused for CACHE_MS, so 1,000 visitors make one Twitch call, not 1,000
// - simultaneous requests share one call in flight
// - if the API fails, the last good answer is served (marked stale) instead of an error
import { CACHE_MS } from './config.js';

const entries = new Map(); // key -> { t, value, pending }

export async function cached(key, fn) {
  const e = entries.get(key) || {};
  if (e.value !== undefined && Date.now() - e.t < CACHE_MS) return e.value;
  if (e.pending) return e.pending;

  e.pending = fn()
    .then((value) => { entries.set(key, { t: Date.now(), value }); return value; })
    .catch((err) => {
      entries.set(key, { ...e, pending: null });
      if (e.value !== undefined) return { ...e.value, stale: true };
      throw err;
    });
  entries.set(key, e);
  return e.pending;
}

export const clearCache = () => entries.clear();
