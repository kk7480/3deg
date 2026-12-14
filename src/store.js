// Tiny JSON-file database: whole DB in memory, atomic debounced writes. Good for a single-user v0;
// the collection API is narrow on purpose so it can move to SQLite/Postgres without touching callers.
import { readFileSync, mkdirSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const EMPTY = () => ({
  version: 1,
  contacts: [],     // one row per email address
  lists: [],
  memberships: [],  // { listId, contactId, addedAt, searchId }
  searches: [],
  sequences: [],
  enrollments: [],
  messages: [],
  events: [],
  settings: {},
});

export const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;

export function createStore(file) {
  let db = EMPTY();
  if (file && existsSync(file)) {
    try { db = { ...EMPTY(), ...JSON.parse(readFileSync(file, 'utf8')) }; } catch (e) {
      console.error(`Could not read ${file}: ${e.message}. Starting empty (the file was left untouched).`);
      file = `${file}.recovered-${Date.now()}`;
    }
  }
  let timer = null;

  function flush() {
    timer = null;
    if (!file) return;
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(db));
    renameSync(tmp, file);
  }

  return {
    get db() { return db; },
    save() { if (!timer) timer = setTimeout(flush, 150); },
    flush() { if (timer) clearTimeout(timer); flush(); },
    reset() { db = EMPTY(); },
  };
}
