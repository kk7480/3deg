import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { createHunterClient } from '../src/hunter.js';
import { createMockFetch } from '../src/mock.js';
import { createStore } from '../src/store.js';
import { createMailer } from '../src/mailer.js';

let app, base;
before(async () => {
  app = createApp({
    hunter: createHunterClient({ fetchImpl: createMockFetch({ latencyMs: 0 }) }),
    store: createStore(null),
    mailer: createMailer('outbox'),
    dayMs: 1000,
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.server.close());

const post = async (p, body, method = 'POST') => {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const t = await r.text();
  if (r.headers.get('content-type')?.includes('ndjson')) return t.trim().split('\n').map((l) => JSON.parse(l));
  return JSON.parse(t);
};
const get = async (p) => (await fetch(base + p)).json();

test('discover search streams people from several companies, then "more" continues without repeats', async () => {
  const ev = await post('/api/search', { query: 'CTOs at fintech startups in Berlin', count: 6 });
  const intent = ev.find((e) => e.type === 'intent');
  assert.equal(intent.intent.kind, 'discover');
  const leads = ev.filter((e) => e.type === 'lead').map((e) => e.lead);
  assert.equal(leads.length, 6);
  assert.ok(new Set(leads.map((l) => l.domain)).size >= 2, 'spread across companies');
  assert.ok(leads.every((l) => l.email && l.confidence > 0 && l.why.length));
  const done = ev.find((e) => e.type === 'done');
  assert.equal(done.hasMore, true);

  const more = await post(`/api/search/${intent.searchId}/more`, { count: 5 });
  const moreLeads = more.filter((e) => e.type === 'lead').map((e) => e.lead);
  assert.equal(moreLeads.length, 5);
  assert.equal(new Set([...leads, ...moreLeads].map((l) => l.email)).size, 11, 'no duplicates');
});

test('company search and person lookup', async () => {
  const ev = await post('/api/search', { query: 'engineering leadership at acme.com' });
  const leads = ev.filter((e) => e.type === 'lead').map((e) => e.lead);
  assert.ok(leads.length > 0 && leads.every((l) => l.domain === 'acme.com'));
  const p = await post('/api/search', { query: 'Jane Doe, VP Sales at globex.io' });
  const one = p.filter((e) => e.type === 'lead');
  assert.equal(one.length, 1);
  assert.equal(one[0].lead.email, 'jane.doe@globex.io');
});

test('list → sequence → send → open → reply stops the sequence', async () => {
  const ev = await post('/api/search', { query: 'founders at design agencies in Lisbon', count: 3 });
  const leads = ev.filter((e) => e.type === 'lead').map((e) => e.lead);
  const added = await post('/api/lists/new/contacts', { name: 'Lisbon agencies', leads });
  assert.equal(added.added, 3);
  const again = await post(`/api/lists/${added.list.id}/contacts`, { leads });
  assert.equal(again.already, 3, 'dedupe by email');

  const seq = await post('/api/sequences', { name: 'Agency intro' });
  assert.equal(seq.steps.length, 4);
  const en = await post(`/api/sequences/${seq.id}/enroll`, { listId: added.list.id });
  assert.equal(en.enrolled, 3);

  // The first send goes out at enrollment; the rest are staggered by 20s — force them now.
  const full = await get(`/api/sequences/${seq.id}`);
  for (const e of full.enrollments.filter((x) => x.currentStep === 0)) await post(`/api/enrollments/${e.id}/send-now`, {});
  let act = await get('/api/activity');
  const sent = act.sent.filter((m) => m.sequenceId === seq.id);
  assert.equal(sent.length, 3);
  assert.match(sent[0].subject, /^Quick question, /);
  assert.ok(!sent[0].text.includes('{{'), 'template rendered');

  // Open via the real tracking pixel; reply via manual signal.
  const pixel = await fetch(`${base}/t/o/${sent[0].trackingId}.gif`);
  assert.equal(pixel.headers.get('content-type'), 'image/gif');
  await post(`/api/messages/${sent[1].id}/signal`, { type: 'replied' });

  const contact0 = await get(`/api/contacts/${sent[0].contactId}`);
  assert.equal(contact0.stage, 'opened');
  const s = await get(`/api/sequences/${seq.id}`);
  assert.equal(s.stats.replied, 1);
  assert.equal(s.stats.opened, 1);
  assert.equal(s.enrollments.find((e) => e.contactId === sent[1].contactId).status, 'replied');

  // Step 2 goes out after its delay (3 "days" = 3s here) only for those who haven't replied.
  for (const e of s.enrollments) await post(`/api/enrollments/${e.id}/send-now`, {});
  act = await get('/api/activity');
  const step2 = act.sent.filter((m) => m.sequenceId === seq.id && m.stepIndex === 1);
  assert.equal(step2.length, 2);
  assert.ok(!step2.some((m) => m.contactId === sent[1].contactId));

  // Unsubscribe link stops everything for that contact.
  await fetch(`${base}/u/${sent[0].trackingId}`, { method: 'POST' });
  const c = await get(`/api/contacts/${sent[0].contactId}`);
  assert.equal(c.stage, 'unsubscribed');
  const en2 = await post(`/api/sequences/${(await post('/api/sequences', { name: 'Second' })).id}/enroll`, { contactIds: [c.id] });
  assert.equal(en2.enrolled, 0);
});

test('click tracking only redirects to links that were in the email', async () => {
  const r = await fetch(`${base}/t/c/nope?u=https://evil.example`, { redirect: 'manual' });
  assert.equal(r.status, 404);
});
