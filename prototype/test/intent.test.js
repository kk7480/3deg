import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIntent, parseMore } from '../src/intent.js';

const pick = (q) => {
  const i = parseIntent(q);
  return { kind: i.kind, company: i.company, dq: i.discoverQuery, sen: i.seniority, dep: i.departments, loc: i.location, n: i.peopleCount, cc: i.companyCount, person: i.person && { name: i.person.fullName, org: i.person.company || i.person.domain, title: i.person.title } };
};

test('roles at one named company', () => {
  const r = pick('senior leadership in technology, infra and ops at Stripe');
  assert.equal(r.kind, 'company');
  assert.deepEqual(r.company, { name: 'Stripe' });
  assert.deepEqual(r.sen, ['executive', 'senior']);
  assert.deepEqual(r.dep, ['it', 'operations']);
  const d = pick('engineering managers at shopify.com');
  assert.deepEqual(d.company, { domain: 'shopify.com' });
});

test('kinds of organisations go to Discover; org words are not mistaken for roles', () => {
  const a = pick('I want to talk to 15 different product agencies');
  assert.equal(a.kind, 'discover');
  assert.equal(a.dq, 'product agencies');
  assert.equal(a.cc, 15);
  assert.deepEqual(a.dep, [], '"product" describes the agencies, not the people');
  const b = pick('heads of programs at aid and development agencies working with youth in Kenya');
  assert.equal(b.dq, 'aid and development agencies with youth in Kenya');
  assert.equal(b.loc, 'Kenya');
  assert.deepEqual(b.dep, ['management']);
  const c = pick('founders of climate tech startups in Nairobi');
  assert.equal(c.dq, 'climate tech startups in Nairobi');
  assert.deepEqual(c.dep, []);
  assert.equal(pick('VP engineering at Series B SaaS companies in New York').dq, 'Series B SaaS companies in New York');
});

test('people counts', () => {
  const r = pick('25 marketing directors at hotel chains in Dubai');
  assert.equal(r.n, 25);
  assert.equal(r.dq, 'hotel chains in Dubai');
  assert.deepEqual(pick('CTOs at fintech startups in Berlin').dep, ['it']);
});

test('a specific person', () => {
  assert.deepEqual(pick('Jane Doe, VP Sales at stripe.com').person, { name: 'Jane Doe', org: 'stripe.com', title: 'VP Sales' });
  assert.deepEqual(pick('Patrick Collison stripe.com').person, { name: 'Patrick Collison', org: 'stripe.com', title: '' });
  assert.equal(pick('https://www.linkedin.com/in/jane-doe').kind, 'person');
});

test('"more" follow-ups', () => {
  assert.deepEqual(parseMore('give me 25 more'), { more: true, count: 25 });
  assert.deepEqual(parseMore('more'), { more: true, count: null });
  assert.equal(parseMore('marketing leaders'), null);
});
