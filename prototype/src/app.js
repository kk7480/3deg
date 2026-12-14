// Shared wiring: build the Hunter client from environment (real or mock).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHunterClient } from './hunter.js';
import { createMockFetch } from './mock.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function isMock() {
  return ['1', 'true', 'yes'].includes(String(process.env.HUNTER_MOCK ?? '').toLowerCase());
}

export function hunterFromEnv(overrides = {}) {
  const mock = isMock();
  const ttlDays = Number(process.env.HUNTER_CACHE_TTL_DAYS ?? 30);
  return createHunterClient({
    fetchImpl: mock ? createMockFetch() : globalThis.fetch,
    cacheDir: ttlDays > 0 ? path.join(ROOT, '.cache', mock ? 'hunter-mock' : 'hunter') : null,
    cacheTtlMs: ttlDays * 24 * 60 * 60 * 1000,
    ...overrides,
  });
}
