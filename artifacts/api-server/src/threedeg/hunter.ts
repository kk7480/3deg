// Hunter.io v2 client: retries, rate-limit backoff, pluggable cache, credit accounting.
import { createHash } from "node:crypto";

export class HunterError extends Error {
  status?: number;
  code?: string;
  endpoint?: string;
  constructor(message: string, opts: { status?: number; code?: string; endpoint?: string } = {}) {
    super(message);
    this.name = "HunterError";
    Object.assign(this, opts);
  }
}

/** Approximate credits for a successful, uncached call. Finder / search only charge when something is returned. */
export const CREDIT_COST: Record<string, number> = {
  "email-finder": 1,
  "email-verifier": 0.5,
  "domain-search": 1,
  "people/find": 1,
  "companies/find": 1,
  "combined/find": 1,
  discover: 0,
  account: 0,
};

// Hunter returns loosely-shaped JSON; the engine reads it defensively.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type HunterData = any;
export type HunterResult = { status: number; data: HunterData; meta: HunterData; cached?: boolean };

export interface HunterCache {
  get(key: string): Promise<HunterResult | null>;
  set(key: string, value: HunterResult): Promise<void>;
}

export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<Response>;

export interface HunterClient {
  stats: { calls: number; cacheHits: number; credits: number };
  account(): Promise<HunterResult>;
  emailFinder(p: Record<string, unknown>): Promise<HunterResult>;
  emailVerifier(email: string): Promise<HunterResult>;
  domainSearch(p: Record<string, unknown>): Promise<HunterResult>;
  combinedEnrich(email: string): Promise<HunterResult>;
  discover(body: Record<string, unknown>): Promise<HunterResult>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createHunterClient({
  apiKey = process.env.HUNTER_API_KEY,
  baseUrl = "https://api.hunter.io/v2",
  fetchImpl = globalThis.fetch as FetchLike,
  cache = null,
  maxRetries = 4,
  retryDelayMs = 1000,
}: {
  apiKey?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  cache?: HunterCache | null;
  maxRetries?: number;
  retryDelayMs?: number;
} = {}): HunterClient {
  const stats = { calls: 0, cacheHits: 0, credits: 0 };

  async function call(
    endpoint: string,
    params: Record<string, unknown> = {},
    { useCache = true, method = "GET", body = null }: { useCache?: boolean; method?: string; body?: Record<string, unknown> | null } = {},
  ): Promise<HunterResult> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params).sort(([a], [b]) => a.localeCompare(b))) {
      if (v !== undefined && v !== null && v !== "") qs.append(k, String(v));
    }
    const query = qs.toString();
    const key = createHash("sha1").update(`${method} ${endpoint}?${query} ${body ? JSON.stringify(body) : ""}`).digest("hex");

    if (useCache && cache) {
      const hit = await cache.get(key).catch(() => null);
      if (hit) {
        stats.cacheHits++;
        return { ...hit, cached: true };
      }
    }

    const url = `${baseUrl}/${endpoint}${query ? `?${query}` : ""}`;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (apiKey) headers["X-API-KEY"] = apiKey;
    if (body) headers["Content-Type"] = "application/json";

    for (let attempt = 0; ; attempt++) {
      stats.calls++;
      let res: Response;
      try {
        res = await fetchImpl(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
      } catch (err) {
        if (attempt < maxRetries) {
          await sleep(retryDelayMs * 2 ** attempt);
          continue;
        }
        throw new HunterError(`Network error calling Hunter: ${(err as Error).message}`, { endpoint });
      }

      // 202: verification still running; 222: unexpected SMTP response — both retryable.
      const retryable = res.status === 429 || res.status >= 500 || res.status === 202 || res.status === 222;
      if (retryable && attempt < maxRetries) {
        const retryAfter = Number(res.headers?.get?.("retry-after"));
        await sleep(retryAfter > 0 ? retryAfter * 1000 : retryDelayMs * 2 ** attempt);
        continue;
      }

      const json = (await res.json().catch(() => ({}))) as HunterData;

      if (res.status >= 200 && res.status < 300 && res.status !== 202) {
        const result: HunterResult = { status: res.status, data: json.data ?? null, meta: json.meta ?? null };
        const found =
          endpoint === "email-finder" ? Boolean(result.data?.email)
          : endpoint === "domain-search" ? (result.data?.emails?.length ?? 0) > 0
          : endpoint === "discover" ? false
          : Boolean(result.data);
        if (found) stats.credits += CREDIT_COST[endpoint] ?? 0;
        if (useCache && cache) await cache.set(key, result).catch(() => undefined);
        return result;
      }

      // Not found / removed-on-request are normal outcomes.
      if (res.status === 404 || res.status === 451) {
        const result: HunterResult = { status: res.status, data: null, meta: null };
        if (useCache && cache) await cache.set(key, result).catch(() => undefined);
        return result;
      }

      const err = json.errors?.[0];
      throw new HunterError(err?.details || `Hunter returned HTTP ${res.status}`, { status: res.status, code: err?.id, endpoint });
    }
  }

  return {
    stats,
    account: () => call("account", {}, { useCache: false }),
    emailFinder: (p) => call("email-finder", p),
    emailVerifier: (email) => call("email-verifier", { email }),
    domainSearch: (p) => call("domain-search", p),
    combinedEnrich: (email) => call("combined/find", { email }),
    discover: (body) => call("discover", {}, { method: "POST", body }),
  };
}
