// 3 Degrees web server: static UI + JSON API (prospecting, CRM, sequences, tracking). No dependencies.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, hunterFromEnv, isMock } from './app.js';
import { ensureEnvProxy } from './proxy.js';
import { parseInput, planFor, normalizeRecord, hostOf } from './normalize.js';
import { resolveMany, searchCompany, LEAD_COLUMNS } from './resolve.js';
import { parseMore } from './intent.js';
import { createProspector } from './prospect.js';
import { createStore } from './store.js';
import { createCrm, STAGES, DEFAULT_STEPS } from './crm.js';
import { createMailer } from './mailer.js';
import { scoreLead, band, statusOf } from './score.js';
import { toCsv } from './csv.js';

const PUBLIC = path.join(ROOT, 'public');
const MAX_BODY = 5 * 1024 * 1024;
const MAX_ROWS = 2000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

const httpError = (status, message) => Object.assign(new Error(message), { status });

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw httpError(413, 'Request too large');
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw httpError(400, 'Invalid JSON');
  }
}

function ndjson(res) {
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  let open = true;
  res.on('close', () => { open = false; });
  return (obj) => { if (open) res.write(JSON.stringify(obj) + '\n'); };
}

export function createApp({
  hunter = hunterFromEnv(),
  store = createStore(process.env.DATA_FILE ?? path.join(ROOT, 'data', isMock() ? '3deg-mock.json' : '3deg.json')),
  mailer = createMailer(),
  baseUrl = process.env.PUBLIC_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`,
  dayMs = Number(process.env.SEQUENCE_DAY_MS ?? 86400000),
} = {}) {
  const prospector = createProspector({ hunter, store });
  const crm = createCrm({ store, mailer, baseUrl, dayMs });

  const inputsFrom = (body) => (Array.isArray(body.records) ? body.records.map((r) => normalizeRecord(r)) : parseInput(body.text ?? '').inputs);

  // [method, pattern, handler(params, body, req, res)] — return a value to send JSON, or undefined if handled.
  const routes = [
    ['GET', '/api/health', () => ({ ok: true, mock: isMock(), mailer: mailer.kind, simulatedSending: mailer.simulated })],

    ['GET', '/api/account', async () => {
      const r = await hunter.account();
      const d = r.data ?? {};
      return { mock: isMock(), plan: d.plan_name, resetDate: d.reset_date, credits: d.requests?.credits ?? null };
    }],

    ['GET', '/api/dashboard', () => crm.dashboard()],

    // ── Prospecting ──
    ['POST', '/api/search', async (p, body, req, res) => {
      const query = String(body.query ?? '').trim();
      if (!query) throw httpError(400, 'Type who you want to reach');
      const emit = ndjson(res);
      const more = parseMore(query);
      if (more && body.searchId) {
        const session = prospector.load(body.searchId);
        if (!session) throw httpError(404, 'That search has expired. Run it again.');
        await prospector.run(session, more.count ?? body.count ?? 10, emit);
      } else {
        const session = prospector.start(query, body.overrides ?? {});
        await prospector.run(session, Number(body.count) || session.intent.peopleCount, emit);
      }
      res.end();
    }],
    ['POST', '/api/search/:id/more', async (p, body, req, res) => {
      const session = prospector.load(p.id);
      if (!session) throw httpError(404, 'That search has expired. Run it again.');
      const emit = ndjson(res);
      await prospector.run(session, Math.min(Number(body.count) || 10, 100), emit);
      res.end();
    }],
    ['GET', '/api/searches', () => store.db.searches.slice(0, 50).map(({ leads, cursor, ...s }) => ({ ...s, count: leads?.length ?? 0 }))],
    ['GET', '/api/searches/:id', (p) => {
      const s = store.db.searches.find((x) => x.id === p.id);
      if (!s) throw httpError(404, 'Search not found');
      const { cursor, ...rest } = s;
      return { ...rest, hasMore: !cursor?.exhausted || (cursor?.reserve?.length ?? 0) > 0 };
    }],

    // Verify a set of emails (0.5 credit each unless cached). Updates contacts that exist.
    ['POST', '/api/verify', async (p, body) => {
      const emails = [...new Set((body.emails ?? []).map((e) => String(e).toLowerCase()))].slice(0, 200);
      const out = {};
      for (const email of emails) {
        try {
          const v = await hunter.emailVerifier(email);
          const verification = v.data ? { status: v.data.status, score: v.data.score ?? null } : null;
          const prior = body.scores?.[email] ?? null;
          const confidence = scoreLead({ emailScore: prior, verification });
          out[email] = { verification, confidence, band: band(confidence), status: statusOf({ email, verification }) };
          const c = store.db.contacts.find((x) => x.email === email);
          if (c && verification) { c.verification = verification.status; c.confidence = confidence; c.band = band(confidence); }
        } catch (err) {
          out[email] = { error: err.message };
        }
      }
      store.save();
      return { results: out, creditsSpent: emails.length * 0.5 };
    }],

    // ── Lists & contacts ──
    ['GET', '/api/lists', () => crm.lists()],
    ['POST', '/api/lists', (p, body) => crm.createList(body)],
    ['GET', '/api/lists/:id', (p) => crm.getList(p.id) ?? (() => { throw httpError(404, 'List not found'); })()],
    ['PATCH', '/api/lists/:id', (p, body) => crm.updateList(p.id, body)],
    ['DELETE', '/api/lists/:id', (p) => { crm.deleteList(p.id); return { ok: true }; }],
    ['POST', '/api/lists/:id/contacts', (p, body) => {
      let listId = p.id;
      if (listId === 'new') listId = crm.createList({ name: body.name, query: body.query ?? null }).id;
      return crm.addToList(listId, body.leads ?? [], body.contactIds ?? [], { searchId: body.searchId, query: body.query });
    }],
    ['POST', '/api/lists/:id/remove', (p, body) => { crm.removeFromList(p.id, body.contactIds ?? []); return { ok: true }; }],
    ['GET', '/api/lists/:id/export', (p, body, req, res) => {
      const l = crm.getList(p.id);
      if (!l) throw httpError(404, 'List not found');
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${l.name.replace(/[^\w-]+/g, '-')}.csv"` });
      res.end(toCsv(l.contacts, [...LEAD_COLUMNS.filter(([h]) => !['status', 'source', 'notes', 'verification'].includes(h)), ['verification', (c) => c.verification ?? ''], ['stage', (c) => c.stage]]));
    }],
    ['GET', '/api/contacts/:id', (p) => crm.getContact(p.id) ?? (() => { throw httpError(404, 'Contact not found'); })()],
    ['PATCH', '/api/contacts/:id', (p, body) => crm.updateContact(p.id, body)],
    ['GET', '/api/stages', () => STAGES],

    // ── Sequences ──
    ['GET', '/api/sequences', () => crm.sequences()],
    ['GET', '/api/sequences/template', () => DEFAULT_STEPS],
    ['POST', '/api/sequences', (p, body) => crm.createSequence(body)],
    ['GET', '/api/sequences/:id', (p) => crm.getSequence(p.id) ?? (() => { throw httpError(404, 'Sequence not found'); })()],
    ['PUT', '/api/sequences/:id', (p, body) => crm.updateSequence(p.id, body)],
    ['DELETE', '/api/sequences/:id', (p) => { crm.deleteSequence(p.id); return { ok: true }; }],
    ['POST', '/api/sequences/:id/enroll', async (p, body) => {
      const r = crm.enroll(p.id, body);
      await crm.tick(); // send anything due now (step 1 with no delay)
      return r;
    }],
    ['POST', '/api/enrollments/:id/:action', async (p) => {
      if (!['pause', 'resume', 'stop', 'send-now'].includes(p.action)) throw httpError(400, 'Unknown action');
      const e = crm.enrollmentAction(p.id, p.action);
      if (p.action === 'send-now') await crm.tick();
      return e;
    }],

    // ── Activity & signals ──
    ['GET', '/api/activity', () => crm.activity()],
    ['POST', '/api/messages/:id/signal', (p, body) => {
      const type = body.type;
      if (!['opened', 'clicked', 'replied', 'bounced', 'unsubscribed'].includes(type)) throw httpError(400, 'Unknown signal');
      // Opens/clicks/bounces only come from real tracking, except in the simulated outbox where they can be faked for testing.
      if (['opened', 'clicked', 'bounced'].includes(type) && !mailer.simulated) throw httpError(400, 'Opens, clicks and bounces are recorded automatically');
      return crm.recordSignal(type, { messageId: p.id, meta: { manual: true } }) ?? (() => { throw httpError(404, 'Message not found'); })();
    }],
    ['POST', '/api/tick', async () => crm.tick()],

    ['GET', '/api/settings', () => ({ ...crm.settings(), mailer: mailer.kind, simulatedSending: mailer.simulated, baseUrl })],
    ['PUT', '/api/settings', (p, body) => {
      const allowed = ['fromName', 'fromEmail', 'company', 'dailyLimit', 'signature'];
      for (const k of allowed) if (body[k] !== undefined) store.db.settings[k] = k === 'dailyLimit' ? Math.max(1, Number(body[k]) || 50) : String(body[k]);
      store.save();
      return crm.settings();
    }],

    // ── v0.1 list resolver (used by "Import a list") ──
    ['POST', '/api/preview', (p, body) => {
      const parsed = body.records ? { inputs: inputsFrom(body), columns: null } : parseInput(body.text ?? '');
      const opts = { verify: body.verify !== false, enrich: Boolean(body.enrich) };
      const rows = parsed.inputs.slice(0, MAX_ROWS).map((input, i) => ({ index: i, input, plan: planFor(input, opts) }));
      return { rows, columns: parsed.columns, estimatedCredits: rows.reduce((s, r) => s + r.plan.credits, 0), truncated: parsed.inputs.length > MAX_ROWS };
    }],
    ['POST', '/api/resolve', async (p, body, req, res) => {
      const inputs = inputsFrom(body).slice(0, MAX_ROWS);
      const opts = { verify: body.verify !== false, enrich: Boolean(body.enrich) };
      const emit = ndjson(res);
      const before = { ...hunter.stats };
      emit({ type: 'start', total: inputs.length });
      await resolveMany(inputs, hunter, opts, { concurrency: Number(process.env.RESOLVE_CONCURRENCY ?? 3), onResult: (lead) => emit({ type: 'lead', lead }) });
      emit({ type: 'done', creditsSpent: hunter.stats.credits - before.credits, cacheHits: hunter.stats.cacheHits - before.cacheHits });
      res.end();
    }],
    ['POST', '/api/company', async (p, body) => {
      const raw = String(body.query ?? '').trim();
      if (!raw) throw httpError(400, 'Enter a company name or domain');
      const host = /\.|\//.test(raw) ? hostOf(raw) : null;
      return searchCompany({ domain: host ?? undefined, company: host ? undefined : raw, department: body.department, seniority: body.seniority, title: body.title, limit: Math.min(Number(body.limit) || 10, 100), offset: Number(body.offset) || 0, verify: Boolean(body.verify), enrich: Boolean(body.enrich) }, hunter);
    }],
    ['POST', '/api/export', (p, body, req, res) => { send(res, 200, toCsv(body.leads ?? [], LEAD_COLUMNS), 'text/csv; charset=utf-8'); }],

    // ── Tracking (public endpoints, reached from recipients' mail clients) ──
    ['GET', '/t/o/:file', (p, body, req, res) => {
      crm.recordSignal('opened', { trackingId: p.file.replace(/\.gif$/, '') });
      res.writeHead(200, { 'content-type': 'image/gif', 'cache-control': 'no-store, max-age=0' });
      res.end(PIXEL);
    }],
    ['GET', '/t/c/:tid', (p, body, req, res) => {
      const url = new URL(req.url, 'http://x').searchParams.get('u') ?? '';
      const msg = store.db.messages.find((m) => m.trackingId === p.tid);
      // Only redirect to links that were actually in that email — never an open redirect.
      if (!msg || !/^https?:\/\//i.test(url) || !msg.text.includes(url)) return send(res, 404, 'Link not found', 'text/plain; charset=utf-8');
      crm.recordSignal('clicked', { trackingId: p.tid, meta: { url } });
      res.writeHead(302, { location: url });
      res.end();
    }],
    ['GET', '/u/:tid', (p, body, req, res) => {
      const ok = store.db.messages.some((m) => m.trackingId === p.tid);
      send(res, ok ? 200 : 404, page(ok
        ? `<h1>Unsubscribe</h1><p>Stop receiving these emails?</p><form method="post"><button>Unsubscribe me</button></form>`
        : '<h1>Link not found</h1>'), 'text/html; charset=utf-8');
    }],
    ['POST', '/u/:tid', (p, body, req, res) => {
      const m = crm.recordSignal('unsubscribed', { trackingId: p.tid });
      send(res, m ? 200 : 404, page(m ? '<h1>You’re unsubscribed</h1><p>You won’t hear from us again.</p>' : '<h1>Link not found</h1>'), 'text/html; charset=utf-8');
    }],
  ].map(([method, pattern, handler]) => {
    const keys = [];
    const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
    return { method, re, keys, handler };
  });

  async function serveStatic(req, res) {
    const url = new URL(req.url, 'http://x');
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Forbidden' });
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(data);
    } catch {
      // SPA fallback for client-side routes.
      if (!path.extname(file)) return serveStatic({ url: '/' }, res);
      send(res, 404, { error: 'Not found' });
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re);
        if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        const body = ['POST', 'PUT', 'PATCH'].includes(req.method) && url.pathname.startsWith('/api/') ? await readJson(req) : {};
        const out = await r.handler(params, body, req, res);
        if (out !== undefined && !res.headersSent) send(res, 200, out);
        return;
      }
      if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Unknown endpoint' });
      if (req.method === 'GET') return await serveStatic(req, res);
      send(res, 405, { error: 'Method not allowed' });
    } catch (err) {
      const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) send(res, status === 401 || status === 403 ? 502 : status, { error: err.message });
      else res.end(JSON.stringify({ type: 'error', error: err.message }) + '\n');
    }
  });

  return { server, crm, prospector, store };
}

const page = (inner) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>3 Degrees</title><body style="font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 20px;color:#101828">${inner}<style>button{font:inherit;padding:10px 16px;border-radius:8px;border:0;background:#101828;color:#fff;cursor:pointer}</style></body>`;

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'src', 'server.js')) {
  ensureEnvProxy();
  const { server, crm, store } = createApp();
  const port = Number(process.env.PORT ?? 3000);
  // Local by default: every search can spend Hunter credits, so don't expose this to a network unintentionally.
  const host = process.env.HOST ?? '127.0.0.1';
  const timer = setInterval(() => crm.tick().catch((e) => console.error('scheduler:', e.message)), Number(process.env.TICK_MS ?? 15000));
  const shutdown = () => { clearInterval(timer); store.flush(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  server.listen(port, host, () => {
    console.log(`3 Degrees running at http://${host}:${port}${isMock() ? '  (MOCK Hunter — no credits spent)' : ''}`);
  });
}
