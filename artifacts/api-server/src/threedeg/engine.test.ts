// Unit tests for the 3 Degrees engine (no network, no database).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIntent, parseMore } from "./intent";
import { scoreLead, band, statusOf, titleSimilarity, companyMatches } from "./score";
import { normalizeRecord, parseFreeCells, splitName, linkedinHandleOf } from "./normalize";
import { createHunterClient, type HunterCache, type HunterResult } from "./hunter";
import { createMockFetch } from "./mock";
import { resolvePerson } from "./leads";
import { renderTemplate, toTrackedHtml } from "./crm";
import { FAULT_LINES } from "./faultLines";

const pick = (q: string) => {
  const i = parseIntent(q);
  return {
    kind: i.kind, company: i.company, dq: i.discoverQuery, sen: i.seniority, dep: i.departments, loc: i.location, n: i.peopleCount, cc: i.companyCount,
    person: i.person && { name: i.person.fullName, org: i.person.company || i.person.domain, title: i.person.title },
  };
};

test("intent: roles at one named company", () => {
  const r = pick("senior leadership in technology, infra and ops at Stripe");
  assert.equal(r.kind, "company");
  assert.deepEqual(r.company, { name: "Stripe" });
  assert.deepEqual(r.sen, ["executive", "senior"]);
  assert.deepEqual(r.dep, ["it", "operations"]);
  assert.deepEqual(pick("engineering managers at shopify.com").company, { domain: "shopify.com" });
  const m = pick("I want to find out some senior leadership in technology, in infra, in ops of that particular company in London at Monzo");
  assert.deepEqual(m.company, { name: "Monzo" });
  assert.equal(m.loc, "London");
});

test("intent: kinds of organisations go to Discover; org words are not read as roles", () => {
  const a = pick("I want to talk to 15 different product agencies");
  assert.equal(a.kind, "discover");
  assert.equal(a.dq, "product agencies");
  assert.equal(a.cc, 15);
  assert.equal(a.n, 30, "15 companies × 2 people");
  assert.deepEqual(a.dep, []);
  const b = pick("heads of programs at aid and development agencies working with youth in Kenya");
  assert.equal(b.dq, "aid and development agencies with youth in Kenya");
  assert.equal(b.loc, "Kenya");
  assert.deepEqual(b.dep, ["management"]);
  assert.equal(pick("founders of climate tech startups in Nairobi").dq, "climate tech startups in Nairobi");
  assert.equal(pick("VP engineering at Series B SaaS companies in New York").dq, "Series B SaaS companies in New York");
});

test("intent: counts, CxOs and people", () => {
  const r = pick("25 marketing directors at hotel chains in Dubai");
  assert.equal(r.n, 25);
  assert.equal(r.dq, "hotel chains in Dubai");
  assert.deepEqual(pick("CTOs at fintech startups in Berlin").dep, ["it"]);
  assert.deepEqual(pick("CEO and board leadership at Stratera").dep, [], "a CEO is not a technology role");
  assert.deepEqual(pick("Jane Doe, VP Sales at stripe.com").person, { name: "Jane Doe", org: "stripe.com", title: "VP Sales" });
  assert.deepEqual(pick("Patrick Collison stripe.com").person, { name: "Patrick Collison", org: "stripe.com", title: "" });
  assert.equal(pick("https://www.linkedin.com/in/jane-doe").kind, "person");
});

test("intent: fault-line queries read as roles at the account", () => {
  for (const l of FAULT_LINES) {
    const r = pick(l.query("Stratera"));
    assert.equal(r.kind, "company", l.query("Stratera"));
    assert.deepEqual(r.company, { name: "Stratera" });
    assert.ok(r.sen.includes("executive"));
  }
  assert.deepEqual(pick(FAULT_LINES[1].query("Stratera")).dep, ["finance", "operations"]);
  assert.deepEqual(pick(FAULT_LINES[2].query("Stratera")).dep, ["it"]);
});

test("intent: “more” follow-ups", () => {
  assert.deepEqual(parseMore("give me 25 more"), { count: 25 });
  assert.deepEqual(parseMore("more"), { count: null });
  assert.equal(parseMore("marketing leaders"), null);
});

test("score: verification drives confidence; identity doubts subtract", () => {
  assert.equal(scoreLead({ emailScore: 70, verification: { status: "valid", score: 96 } }), 96);
  assert.equal(scoreLead({ emailScore: 95, verification: { status: "invalid" } }), 0);
  assert.ok(scoreLead({ emailScore: 95, verification: { status: "accept_all" } }) <= 75);
  assert.equal(scoreLead({ emailScore: 80, verification: { status: "unknown" } }), 56);
  assert.equal(scoreLead({ emailScore: 90, verification: { status: "valid" }, identityPenalty: 15 }), 75);
  assert.deepEqual([band(80), band(79), band(1), band(0)], ["high", "medium", "low", "none"]);
  assert.equal(statusOf({ email: "a@b.c", verification: { status: "accept_all" } }), "risky");
  assert.equal(titleSimilarity("CTO", "Chief Technology Officer"), 1);
  assert.ok(titleSimilarity("CTO", "Chief Financial Officer") < 0.5);
  assert.equal(companyMatches("Acme, Inc.", "ACME"), true);
});

test("normalize: messy person lines", () => {
  assert.deepEqual(splitName("Dr. Priya K. Patel, PhD"), { firstName: "Priya", lastName: "Patel" });
  assert.equal(linkedinHandleOf("https://www.linkedin.com/in/jane-doe-12ab/?trk=x"), "jane-doe-12ab");
  const p = normalizeRecord(parseFreeCells(["Priya Patel - Head of Marketing at globex.io"]));
  assert.deepEqual([p.fullName, p.title, p.domain], ["Priya Patel", "Head of Marketing", "globex.io"]);
  assert.equal(normalizeRecord({ email: "bob@gmail.com" }).domain, "", "webmail is not a company");
});

test("hunter client: retries 429, caches, counts credits only for found results", async () => {
  const store = new Map<string, HunterResult>();
  const cache: HunterCache = { get: async (k) => store.get(k) ?? null, set: async (k, v) => { store.set(k, v); } };
  let n = 0;
  const fetchImpl = async () => (++n === 1
    ? new Response("{}", { status: 429 })
    : new Response(JSON.stringify({ data: { email: "a@b.co", score: 50 } }), { status: 200 }));
  const h = createHunterClient({ fetchImpl, cache, retryDelayMs: 1 });
  const a = await h.emailFinder({ domain: "b.co", full_name: "A B" });
  const b = await h.emailFinder({ full_name: "A B", domain: "b.co" });
  assert.equal(a.data.email, "a@b.co");
  assert.equal(b.cached, true);
  assert.equal(n, 2);
  assert.equal(h.stats.credits, 1);
});

test("resolvePerson: name + company → finder → verifier; title mismatch is flagged", async () => {
  const calls: string[] = [];
  const fetchImpl = async (url: string) => {
    const ep = new URL(url).pathname.replace("/v2/", "");
    calls.push(ep);
    if (ep === "email-finder") return new Response(JSON.stringify({ data: { email: "jane@acme.com", score: 88, first_name: "Jane", last_name: "Doe", position: "Software Engineer", company: "Acme", domain: "acme.com", sources: [{ domain: "acme.com", last_seen_on: "2026-12-01" }] } }), { status: 200 });
    return new Response(JSON.stringify({ data: { status: "valid", score: 97 } }), { status: 200 });
  };
  const h = createHunterClient({ fetchImpl, retryDelayMs: 1 });
  const { lead } = await resolvePerson(normalizeRecord({ fullName: "Jane Doe", title: "VP Sales", company: "Acme" }), h);
  assert.ok(lead);
  assert.equal(lead.email, "jane@acme.com");
  assert.equal(lead.status, "verified");
  assert.equal(lead.confidence, 87, "97 verified − 10 for the title mismatch");
  assert.ok(lead.why.some((w) => /Title differs/.test(w)));
  assert.ok(lead.why.some((w) => /Found on 1 public source/.test(w)));
  assert.deepEqual(calls, ["email-finder", "email-verifier"]);
});

test("mock hunter: discover + domain search filters", async () => {
  const h = createHunterClient({ fetchImpl: createMockFetch({ latencyMs: 0 }) });
  const d = await h.discover({ query: "fintech startups in Berlin", limit: 5 });
  assert.equal(d.data.length, 5);
  assert.equal(d.meta.filters.headquarters_location.include[0].city, "Berlin");
  const s = await h.domainSearch({ domain: d.data[0].domain, seniority: "executive", department: "finance" });
  assert.ok(s.data.emails.length >= 1);
  assert.ok(s.data.emails.every((e: { department: string }) => e.department === "finance"));
});

test("templates render with fallbacks; tracked HTML rewrites links and adds pixel + unsubscribe", () => {
  const c = { firstName: "Jane", company: "Acme", title: null };
  assert.equal(renderTemplate("Hi {{first_name|there}} at {{company}} ({{title|leader}})", c, {}), "Hi Jane at Acme (leader)");
  assert.equal(renderTemplate("Hi {{first_name|there}}", {}, {}), "Hi there");
  const html = toTrackedHtml("See https://seismo.example/a?b=1&c=2\n\nThanks", "abc123", "https://app.example");
  assert.match(html, /href="https:\/\/app\.example\/api\/t\/c\/abc123\?u=https%3A%2F%2Fseismo\.example%2Fa%3Fb%3D1%26c%3D2"/);
  assert.match(html, /\/api\/t\/o\/abc123\.gif/);
  assert.match(html, /\/api\/u\/abc123/);
});
