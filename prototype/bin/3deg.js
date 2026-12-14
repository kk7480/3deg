#!/usr/bin/env node
// 3 Degrees CLI
//   3deg resolve <file.csv|-> [--no-verify] [--enrich] [--out leads.csv] [--json]
//   3deg company <domain|name> [--title "VP Sales"] [--department sales] [--seniority executive] [--limit 10] [--verify]
//   3deg account
import { readFile, writeFile } from 'node:fs/promises';
import { ensureEnvProxy } from '../src/proxy.js';
import { parseArgs } from 'node:util';
import { hunterFromEnv, isMock } from '../src/app.js';
import { parseInput, planFor, hostOf } from '../src/normalize.js';
import { resolveMany, searchCompany, LEAD_COLUMNS } from '../src/resolve.js';
import { toCsv } from '../src/csv.js';

ensureEnvProxy();

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'no-verify': { type: 'boolean' }, enrich: { type: 'boolean' }, verify: { type: 'boolean' },
    out: { type: 'string', short: 'o' }, json: { type: 'boolean' }, 'dry-run': { type: 'boolean' },
    title: { type: 'string' }, department: { type: 'string' }, seniority: { type: 'string' },
    limit: { type: 'string' }, offset: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  },
});

const [cmd, arg] = positionals;
const log = (...a) => console.error(...a);
const USAGE = `3deg — turn partial contact lists into verified leads (Hunter.io)

  3deg resolve <file.csv | ->  [--no-verify] [--enrich] [--dry-run] [--out leads.csv] [--json]
  3deg company <domain | name> [--title "VP Sales"] [--department sales] [--seniority executive] [--limit 10] [--verify]
  3deg account

Set HUNTER_MOCK=1 to use fake data (no credits).`;

if (!cmd || values.help) { console.log(USAGE); process.exit(cmd ? 0 : 1); }
const hunter = hunterFromEnv();
if (isMock()) log('[mock mode — no Hunter credits spent]');

async function emit(leads) {
  const out = values.json ? JSON.stringify(leads, null, 2) + '\n' : toCsv(leads, LEAD_COLUMNS);
  if (values.out) { await writeFile(values.out, out); log(`Wrote ${leads.length} rows to ${values.out}`); }
  else process.stdout.write(out);
}

if (cmd === 'account') {
  const r = await hunter.account();
  console.log(JSON.stringify({ plan: r.data?.plan_name, reset: r.data?.reset_date, credits: r.data?.requests?.credits }, null, 2));
} else if (cmd === 'resolve') {
  if (!arg) { log(USAGE); process.exit(1); }
  const text = arg === '-' ? await new Promise((r) => { let s = ''; process.stdin.on('data', (d) => (s += d)).on('end', () => r(s)); }) : await readFile(arg, 'utf8');
  const { inputs } = parseInput(text);
  const opts = { verify: !values['no-verify'], enrich: Boolean(values.enrich) };
  const est = inputs.reduce((s, i) => s + planFor(i, opts).credits, 0);
  log(`${inputs.length} rows · up to ~${est} credits (cached lookups are free)`);
  if (values['dry-run']) {
    for (const [i, input] of inputs.entries()) { const p = planFor(input, opts); log(`${i + 1}. ${input.fullName || input.linkedinHandle || input.email || '?'} @ ${input.domain || input.company || '?'} → ${p.strategy}${p.reason ? ` (${p.reason})` : ''}`); }
    process.exit(0);
  }
  let done = 0;
  const leads = await resolveMany(inputs, hunter, opts, { onResult: (l) => log(`[${++done}/${inputs.length}] ${l.fullName || '—'} ${l.email || ''} ${l.status} ${l.confidence}`) });
  await emit(leads);
  log(`Credits spent ≈ ${hunter.stats.credits} · cache hits ${hunter.stats.cacheHits}`);
} else if (cmd === 'company') {
  if (!arg) { log(USAGE); process.exit(1); }
  const host = /\.|\//.test(arg) ? hostOf(arg) : null;
  const r = await searchCompany({
    domain: host ?? undefined, company: host ? undefined : arg, title: values.title, department: values.department,
    seniority: values.seniority, limit: Number(values.limit ?? 10), offset: Number(values.offset ?? 0), verify: Boolean(values.verify),
  }, hunter);
  log(`${r.organization} (${r.domain}) · pattern ${r.pattern ?? '?'} · ${r.total} known people`);
  await emit(r.leads);
} else { log(USAGE); process.exit(1); }
