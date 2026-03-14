export type SimpleCache = {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
};

export function createMapCache(): SimpleCache {
  const store = new Map<string, { value: unknown; expiresAt?: number }>();

  return {
    async get<T>(key: string): Promise<T | undefined> {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return entry.value as T;
    },
    async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
      const expiresAt =
        typeof ttlSeconds === 'number' ? Date.now() + ttlSeconds * 1000 : undefined;
      store.set(key, { value, expiresAt });
    },
  };
}

