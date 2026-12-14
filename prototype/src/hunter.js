// Thin Hunter.io v2 client: retries, rate-limit backoff, on-disk cache, credit accounting.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class HunterError extends Error {
  constructor(message, { status, code, endpoint } = {}) {
    super(message);
    this.name = 'HunterError';
    this.status = status;
    this.code = code;
    this.endpoint = endpoint;
  }
}

// Approximate credit cost of a *successful, uncached* call, per Hunter's pricing.
// Finder / domain search only charge when something is returned.
export const CREDIT_COST = {
  'email-finder': 1,
  'email-verifier': 0.5,
  'domain-search': 1,
  'people/find': 1,
  'companies/find': 1,
  'combined/find': 1,
  account: 0,
  discover: 0, // free
};

const DAY = 24 * 60 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createHunterClient({
  apiKey = process.env.HUNTER_API_KEY,
  baseUrl = 'https://api.hunter.io/v2',
  fetchImpl = globalThis.fetch,
  cacheDir = null,
  cacheTtlMs = 30 * DAY,
  maxRetries = 4,
  retryDelayMs = 1000,
} = {}) {
  const stats = { calls: 0, cacheHits: 0, credits: 0 };

  const cacheFile = (key) => path.join(cacheDir, key.slice(0, 2), `${key}.json`);

  async function readCache(key) {
    if (!cacheDir) return null;
    try {
      const entry = JSON.parse(await readFile(cacheFile(key), 'utf8'));
      if (Date.now() - entry.at > cacheTtlMs) return null;
      return entry.result;
    } catch {
      return null;
    }
  }

  async function writeCache(key, result) {
    if (!cacheDir) return;
    const file = cacheFile(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ at: Date.now(), result }));
  }

  async function call(endpoint, params = {}, { cache = true, method = 'GET', body = null } = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params).sort(([a], [b]) => a.localeCompare(b))) {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
    }
    const query = qs.toString();
    const key = createHash('sha1').update(`${method} ${endpoint}?${query} ${body ? JSON.stringify(body) : ''}`).digest('hex');

    if (cache) {
      const hit = await readCache(key);
      if (hit) {
        stats.cacheHits++;
        return { ...hit, cached: true };
      }
    }

    const url = `${baseUrl}/${endpoint}${query ? `?${query}` : ''}`;
    const headers = { Accept: 'application/json' };
    if (apiKey) headers['X-API-KEY'] = apiKey;
    if (body) headers['Content-Type'] = 'application/json';

    for (let attempt = 0; ; attempt++) {
      stats.calls++;
      let res;
      try {
        res = await fetchImpl(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
      } catch (err) {
        if (attempt < maxRetries) {
          await sleep(retryDelayMs * 2 ** attempt);
          continue;
        }
        throw new HunterError(`Network error calling Hunter: ${err.message}`, { endpoint });
      }

      // 202: verification still in progress — Hunter asks to retry shortly.
      // 222: verification failed due to unexpected SMTP response — also retryable.
      const retryable = res.status === 429 || res.status >= 500 || res.status === 202 || res.status === 222;
      if (retryable && attempt < maxRetries) {
        const retryAfter = Number(res.headers?.get?.('retry-after'));
        await sleep(retryAfter > 0 ? retryAfter * 1000 : retryDelayMs * 2 ** attempt);
        continue;
      }

      const json = await res.json().catch(() => ({}));

      if (res.status >= 200 && res.status < 300 && res.status !== 202) {
        const result = { status: res.status, data: json.data ?? null, meta: json.meta ?? null };
        const found = endpoint === 'email-finder' ? Boolean(result.data?.email)
          : endpoint === 'domain-search' ? (result.data?.emails?.length ?? 0) > 0
          : endpoint === 'discover' ? false
          : Boolean(result.data);
        if (found) stats.credits += CREDIT_COST[endpoint] ?? 0;
        if (cache) await writeCache(key, result);
        return result;
      }

      // Not found (enrichment / finder) and "claimed / removed on request" are normal outcomes, not failures.
      if (res.status === 404 || res.status === 451) {
        const result = { status: res.status, data: null, meta: null };
        if (cache) await writeCache(key, result);
        return result;
      }

      const err = json.errors?.[0];
      throw new HunterError(err?.details || `Hunter returned HTTP ${res.status}`, {
        status: res.status,
        code: err?.id,
        endpoint,
      });
    }
  }

  return {
    stats,
    call,
    account: () => call('account', {}, { cache: false }),
    emailFinder: (p) => call('email-finder', p),
    emailVerifier: (email) => call('email-verifier', { email }),
    domainSearch: (p) => call('domain-search', p),
    personEnrich: (p) => call('people/find', p),
    companyEnrich: (domain) => call('companies/find', { domain }),
    combinedEnrich: (email) => call('combined/find', { email }),
    // Natural-language company search. Free. body: { query, limit, offset, ...filters }
    discover: (body) => call('discover', {}, { method: 'POST', body }),
  };
}
