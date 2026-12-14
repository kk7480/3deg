import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHunterClient } from '../src/hunter.js';
import { createMockFetch } from '../src/mock.js';
import { resolveLead, resolveMany, searchCompany } from '../src/resolve.js';
import { normalizeRecord } from '../src/normalize.js';

/** A scripted fake Hunter: map endpoint → handler(query) → [status, body]. Records calls. */
function fakeHunter(handlers) {
  const calls = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    const ep = u.pathname.replace('/v2/', '');
    const q = Object.fromEntries(u.searchParams);
    calls.push({ ep, q });
    const [status, body] = handlers[ep]?.(q) ?? [404, {}];
    return new Response(JSON.stringify(body), { status });
  };
  return { hunter: createHunterClient({ fetchImpl, apiKey: 'test', retryDelayMs: 1 }), calls };
}

test('name + company → finder → verifier → verified lead', async () => {
  const { hunter, calls } = fakeHunter({
    'email-finder': () => [200, { data: { email: 'jane@acme.com', score: 88, first_name: 'Jane', last_name: 'Doe', position: 'VP of Sales', company: 'Acme', domain: 'acme.com', verification: { status: null } } }],
    'email-verifier': () => [200, { data: { status: 'valid', score: 97 } }],
  });
  const lead = await resolveLead(normalizeRecord({ fullName: 'Jane Doe', title: 'VP Sales', company: 'Acme' }), hunter);
  assert.equal(lead.email, 'jane@acme.com');
  assert.equal(lead.status, 'verified');
  assert.equal(lead.confidence, 97);
  assert.equal(lead.band, 'high');
  assert.deepEqual(calls[0].q, { company: 'Acme', first_name: 'Jane', last_name: 'Doe' });
  assert.equal(lead.notes.length, 0);
});

test('recent valid verification from finder skips the verifier (saves credits)', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const { hunter, calls } = fakeHunter({
    'email-finder': () => [200, { data: { email: 'j@acme.com', score: 92, verification: { status: 'valid', date: today } } }],
  });
  const lead = await resolveLead(normalizeRecord({ fullName: 'Jane Doe', domain: 'acme.com' }), hunter);
  assert.equal(lead.status, 'verified');
  assert.equal(calls.filter((c) => c.ep === 'email-verifier').length, 0);
});

test('linkedin-only input uses linkedin_handle', async () => {
  const { hunter, calls } = fakeHunter({
    'email-finder': (q) => [200, { data: q.linkedin_handle === 'john-smith' ? { email: 'john@x.io', score: 70, first_name: 'John', last_name: 'Smith' } : { email: null } }],
  });
  const lead = await resolveLead(normalizeRecord({ linkedin: 'https://linkedin.com/in/john-smith' }), hunter, { verify: false });
  assert.equal(lead.fullName, 'John Smith');
  assert.equal(lead.status, 'unverified');
  assert.equal(lead.confidence, 70);
  assert.equal(calls[0].q.linkedin_handle, 'john-smith');
});

test('name+company miss falls back to LinkedIn handle', async () => {
  const { hunter, calls } = fakeHunter({
    'email-finder': (q) => [200, { data: q.linkedin_handle ? { email: 'jd@acme.com', score: 75 } : { email: null } }],
  });
  const lead = await resolveLead(normalizeRecord({ fullName: 'Jane Doe', company: 'Acme', linkedin: 'linkedin.com/in/jd' }), hunter, { verify: false });
  assert.equal(lead.email, 'jd@acme.com');
  assert.equal(calls.length, 2);
});

test('title at company picks the best title match and penalises identity', async () => {
  const { hunter } = fakeHunter({
    'domain-search': () => [200, { data: { domain: 'hooli.com', organization: 'Hooli', emails: [
      { value: 'cfo@hooli.com', first_name: 'Ann', last_name: 'B', position: 'Chief Financial Officer', confidence: 99 },
      { value: 'gavin@hooli.com', first_name: 'Gavin', last_name: 'Belson', position: 'Chief Technology Officer', confidence: 90 },
    ] } }],
  });
  const lead = await resolveLead(normalizeRecord({ company: 'Hooli', title: 'CTO' }), hunter, { verify: false });
  assert.equal(lead.email, 'gavin@hooli.com');
  assert.equal(lead.confidence, 80);
  assert.match(lead.notes[0], /Matched by title/);
});

test('title / company mismatches are flagged and lower confidence', async () => {
  const { hunter } = fakeHunter({
    'email-finder': () => [200, { data: { email: 'j@acme.com', score: 90, position: 'Software Engineer', company: 'Globex' } }],
  });
  const lead = await resolveLead(normalizeRecord({ fullName: 'Jane Doe', title: 'VP Sales', company: 'Acme' }), hunter, { verify: false });
  assert.equal(lead.confidence, 65);
  assert.equal(lead.notes.length, 2);
  assert.equal(lead.titleOnFile, 'VP Sales');
});

test('not found, needs-input and API errors are per-row, not fatal', async () => {
  const { hunter } = fakeHunter({
    'email-finder': (q) => (q.last_name === 'Boom' ? [400, { errors: [{ id: 'wrong_params', details: 'bad domain' }] }] : [200, { data: { email: null } }]),
  });
  const leads = await resolveMany([
    normalizeRecord({ fullName: 'No One', company: 'Acme' }),
    normalizeRecord({ fullName: 'Solo' }),
    normalizeRecord({ fullName: 'Kaboom Boom', company: 'Acme' }),
  ], hunter);
  assert.deepEqual(leads.map((l) => l.status), ['not_found', 'needs_input', 'error']);
  assert.equal(leads[2].error, 'bad domain');
});

test('hunter client retries 429 and caches results', async (t) => {
  const dir = await import('node:fs/promises').then((fs) => fs.mkdtemp('/tmp/3deg-cache-'));
  let n = 0;
  const fetchImpl = async () => (++n === 1
    ? new Response('{}', { status: 429 })
    : new Response(JSON.stringify({ data: { email: 'a@b.co', score: 50 } }), { status: 200 }));
  const h = createHunterClient({ fetchImpl, cacheDir: dir, retryDelayMs: 1 });
  const a = await h.emailFinder({ domain: 'b.co', full_name: 'A B' });
  const b = await h.emailFinder({ full_name: 'A B', domain: 'b.co' });
  assert.equal(a.data.email, 'a@b.co');
  assert.equal(b.cached, true);
  assert.equal(n, 2);
  assert.equal(h.stats.credits, 1);
});

test('company search with the mock: filters by title and scores', async () => {
  const hunter = createHunterClient({ fetchImpl: createMockFetch({ latencyMs: 0 }) });
  const r = await searchCompany({ domain: 'acme.com', title: 'sales' }, hunter);
  assert.equal(r.organization, 'Acme');
  assert.ok(r.leads.length >= 1);
  assert.ok(r.leads.every((l) => l.department === 'sales' || /sales/i.test(l.title)));
  assert.ok(r.leads.every((l) => l.confidence > 0));
});
