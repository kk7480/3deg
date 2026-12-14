// Shared Hunter client for the API server: real Hunter.io, or the built-in mock when HUNTER_MOCK=1.
import { eq } from "drizzle-orm";
import { db, hunterCacheTable } from "@workspace/db";
import { createHunterClient, type HunterCache, type HunterClient, type HunterResult } from "./hunter";
import { createMockFetch } from "./mock";

export const isMock = () => ["1", "true", "yes"].includes(String(process.env.HUNTER_MOCK ?? "").toLowerCase());

const ttlMs = () => Number(process.env.HUNTER_CACHE_TTL_DAYS ?? 30) * 86_400_000;

/** Hunter responses are public web data keyed by the request, so the cache is shared across tenants. */
const dbCache: HunterCache = {
  async get(key) {
    const [row] = await db.select().from(hunterCacheTable).where(eq(hunterCacheTable.key, key)).limit(1);
    if (!row || Date.now() - row.createdAt.getTime() > ttlMs()) return null;
    return row.result as unknown as HunterResult;
  },
  async set(key, value) {
    const result = value as unknown as Record<string, unknown>;
    await db.insert(hunterCacheTable).values({ key, result }).onConflictDoUpdate({ target: hunterCacheTable.key, set: { result, createdAt: new Date() } });
  },
};

let client: HunterClient | null = null;

/** A fresh stats counter per request (credits spent by *this* search) over a shared cache. */
export function hunterForRequest(): HunterClient {
  const mock = isMock();
  return createHunterClient({
    fetchImpl: mock ? createMockFetch() : undefined,
    cache: mock ? null : ttlMs() > 0 ? dbCache : null,
  });
}

export function hunter(): HunterClient {
  client ??= hunterForRequest();
  return client;
}
