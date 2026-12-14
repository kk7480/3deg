// 3 Degrees web server: static UI + JSON API over the Hunter pipeline. No dependencies.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, hunterFromEnv, isMock } from './app.js';
import { ensureEnvProxy } from './proxy.js';
import { parseInput, planFor, normalizeRecord, hostOf } from './normalize.js';
import { resolveMany, searchCompany, LEAD_COLUMNS } from './resolve.js';
import { toCsv } from './csv.js';

const PUBLIC = path.join(ROOT, 'public');
const MAX_BODY = 5 * 1024 * 1024;
const MAX_ROWS = 2000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

const hunter = hunterFromEnv();

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Request too large'), { status: 413 });
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 });
  }
}

/** Accept either { text } (pasted/CSV) or { records: [...] } (already structured). */
function inputsFrom(body) {
  if (Array.isArray(body.records)) return body.records.map((r) => normalizeRecord(r));
  return parseInput(body.text ?? '').inputs;
}

const routes = {
  'GET /api/health': async () => ({ ok: true, mock: isMock() }),

  'GET /api/account': async () => {
    const r = await hunter.account();
    const d = r.data ?? {};
    return {
      mock: isMock(),
      plan: d.plan_name,
      resetDate: d.reset_date,
      credits: d.requests?.credits ?? null,
      searches: d.requests?.searches ?? null,
      verifications: d.requests?.verifications ?? null,
    };
  },

  // Free: parse + plan, so the user can see what will happen and what it costs before spending credits.
  'POST /api/preview': async (body) => {
    const parsed = body.records ? { inputs: inputsFrom(body), columns: null } : parseInput(body.text ?? '');
    const opts = { verify: body.verify !== false, enrich: Boolean(body.enrich) };
    const rows = parsed.inputs.slice(0, MAX_ROWS).map((input, i) => ({ index: i, input, plan: planFor(input, opts) }));
    const credits = rows.reduce((s, r) => s + r.plan.credits, 0);
    return { rows, columns: parsed.columns, estimatedCredits: credits, truncated: parsed.inputs.length > MAX_ROWS };
  },

  'POST /api/company': async (body) => {
    const raw = String(body.query ?? body.domain ?? body.company ?? '').trim();
    if (!raw) throw Object.assign(new Error('Enter a company name or domain'), { status: 400 });
    const host = /\.|\//.test(raw) ? hostOf(raw) : null;
    return searchCompany({
      domain: host ?? undefined,
      company: host ? undefined : raw,
      department: body.department,
      seniority: body.seniority,
      title: body.title,
      limit: Math.min(Number(body.limit) || 10, 100),
      offset: Number(body.offset) || 0,
      verify: Boolean(body.verify),
      enrich: Boolean(body.enrich),
    }, hunter);
  },

  'POST /api/export': async (body, res) => {
    send(res, 200, toCsv(body.leads ?? [], LEAD_COLUMNS), 'text/csv; charset=utf-8');
    return undefined;
  },
};

// Streaming resolve: one NDJSON line per lead as it completes, then a summary line.
async function handleResolve(req, res) {
  const body = await readJson(req);
  const inputs = inputsFrom(body).slice(0, MAX_ROWS);
  const opts = { verify: body.verify !== false, enrich: Boolean(body.enrich) };
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const before = { ...hunter.stats };
  let aborted = false;
  req.on('close', () => { aborted = true; });
  res.write(JSON.stringify({ type: 'start', total: inputs.length }) + '\n');
  await resolveMany(inputs, hunter, opts, {
    concurrency: Number(process.env.RESOLVE_CONCURRENCY ?? 3),
    onResult: (lead) => { if (!aborted) res.write(JSON.stringify({ type: 'lead', lead }) + '\n'); },
  });
  res.end(JSON.stringify({
    type: 'done',
    creditsSpent: hunter.stats.credits - before.credits,
    cacheHits: hunter.stats.cacheHits - before.cacheHits,
  }) + '\n');
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Forbidden' });
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    send(res, 404, { error: 'Not found' });
  }
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const key = `${req.method} ${url.pathname}`;
  try {
    if (key === 'POST /api/resolve') return await handleResolve(req, res);
    const route = routes[key];
    if (route) {
      const body = req.method === 'POST' ? await readJson(req) : {};
      const out = await route(body, res);
      if (out !== undefined) send(res, 200, out);
      return;
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Unknown endpoint' });
    if (req.method === 'GET') return await serveStatic(req, res);
    send(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (!res.headersSent) send(res, status === 401 || status === 403 ? 502 : status, { error: err.message, hunterStatus: err.status ?? null });
    else res.end();
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'src', 'server.js')) {
  ensureEnvProxy();
  const port = Number(process.env.PORT ?? 3000);
  // Local by default: every call can spend Hunter credits, so don't expose this to a network unintentionally.
  const host = process.env.HOST ?? '127.0.0.1';
  server.listen(port, host, () => {
    console.log(`3 Degrees running at http://${host}:${port}${isMock() ? '  (MOCK Hunter — no credits spent)' : ''}`);
  });
}
