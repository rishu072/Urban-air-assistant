export function createCache(ttlMs, max = 200) {
  const store = new Map();
  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.expires < Date.now()) {
        store.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value) {
      if (store.size >= max) store.delete(store.keys().next().value);
      store.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    },
    clear() {
      store.clear();
    }
  };
}

export async function memo(cache, key, load) {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  return cache.set(key, await load());
}
