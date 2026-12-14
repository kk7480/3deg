// Deterministic fake Hunter.io (HUNTER_MOCK=1): develop and demo without spending credits.
import { createHash } from "node:crypto";
import type { FetchLike } from "./hunter";

const h = (s: string) => parseInt(createHash("md5").update(String(s)).digest("hex").slice(0, 8), 16);

const FIRST = ["Maya", "Daniel", "Priya", "Tom", "Lucia", "Sam", "Hannah", "Omar", "Grace", "Ben", "Aisha", "Jonas", "Elena", "Kenji", "Zara", "Marcus", "Ines", "Ravi", "Chloe", "Tariq", "Nora", "Felix", "Amara", "Leo"];
const LAST = ["Chen", "Okafor", "Raman", "Becker", "Alvarez", "Whitfield", "Kim", "Haddad", "Liu", "Carter", "Mensah", "Novak", "Rossi", "Tanaka", "Ahmed", "Webb", "Duarte", "Iyer", "Laurent", "Aziz", "Lindqvist", "Brandt", "Nwosu", "Moreau"];
const ROLES: [string, string, string][] = [
  ["Chief Executive Officer", "executive", "executive"],
  ["Chief Financial Officer", "executive", "finance"],
  ["Chief Technology Officer", "executive", "it"],
  ["Chief Information Security Officer", "executive", "it"],
  ["VP of Sales", "executive", "sales"],
  ["Head of Procurement", "senior", "operations"],
  ["General Counsel", "executive", "legal"],
  ["VP Operations", "executive", "operations"],
  ["Director of Engineering", "senior", "it"],
  ["Head of Marketing", "executive", "marketing"],
  ["Head of Infrastructure", "senior", "it"],
  ["Product Manager", "senior", "management"],
  ["Finance Manager", "senior", "finance"],
  ["Account Executive", "junior", "sales"],
];

const orgName = (domain: string) => {
  const base = domain.split(".")[0]!;
  return base.charAt(0).toUpperCase() + base.slice(1);
};
const toDomain = (company: string) => `${String(company).toLowerCase().replace(/[^a-z0-9]/g, "")}.com`;
const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

function verificationFor(email: string) {
  const n = h(email) % 10;
  if (/invalid|noreply/.test(email)) return { status: "invalid", score: 0, result: "undeliverable" };
  if (n < 6) return { status: "valid", score: 90 + (n % 10), result: "deliverable" };
  if (n < 8) return { status: "accept_all", score: 60 + n, result: "risky", accept_all: true };
  return { status: "unknown", score: 40, result: "risky" };
}

function peopleAt(domain: string) {
  return ROLES.map(([position, seniority, department], i) => {
    const f = FIRST[(h(domain + i) + i) % FIRST.length]!;
    const l = LAST[(h(domain + "l" + i) + i * 7) % LAST.length]!;
    return {
      value: `${f}.${l}@${domain}`.toLowerCase(), type: "personal", confidence: 62 + (h(f + l + domain) % 37),
      first_name: f, last_name: l, position, seniority, department,
      linkedin: `https://www.linkedin.com/in/${f}-${l}-${h(domain) % 1000}`.toLowerCase(), phone_number: null,
      sources: [{ domain, uri: `https://${domain}/team`, last_seen_on: "2026-12-01" }, { domain: "news.example", uri: "https://news.example/a", last_seen_on: "2026-11-20" }].slice(0, 1 + (h(l) % 2)),
      verification: { status: h(l + domain) % 3 === 0 ? "valid" : null, date: h(l + domain) % 3 === 0 ? "2026-12-02" : null },
    };
  });
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function createMockFetch({ latencyMs = 120 } = {}): FetchLike {
  return async function mockFetch(url, init = {}) {
    await new Promise((r) => setTimeout(r, latencyMs));
    const u = new URL(url);
    const endpoint = u.pathname.replace(/^\/v2\//, "");
    const q = Object.fromEntries(u.searchParams) as Record<string, string>;

    switch (endpoint) {
      case "account":
        return json(200, { data: { plan_name: "Mock", reset_date: null, requests: { credits: { used: 0, available: 1000, remaining: 1000 } } } });

      case "email-finder": {
        let first = q.first_name;
        let last = q.last_name;
        if (q.full_name) [first, last] = [q.full_name.split(" ")[0]!, q.full_name.split(" ").slice(-1)[0]!];
        if (q.linkedin_handle) {
          const parts = q.linkedin_handle.split("-").filter((p) => /^[a-z]+$/i.test(p));
          [first, last] = [parts[0] ?? "alex", parts[1] ?? "morgan"];
          if (/^(nobody|ghost)/.test(q.linkedin_handle)) return json(200, { data: { email: null, score: null } });
        }
        const domain = q.domain || (q.company ? toDomain(q.company) : `${(q.linkedin_handle || "acme").split("-")[0]}co.com`);
        if (/^(unknown|nobody)/i.test(first ?? "")) return json(200, { data: { email: null, score: null, domain } });
        const email = `${first}.${last}@${domain}`.toLowerCase();
        const role = ROLES[h(email) % ROLES.length]!;
        const ver = verificationFor(email);
        const verified = ver.status === "valid" && h(email) % 2 === 1;
        return json(200, {
          data: {
            first_name: cap(first), last_name: cap(last), email, score: 55 + (h(email) % 45), domain,
            accept_all: ver.status === "accept_all", position: role[0], company: orgName(domain),
            linkedin_url: q.linkedin_handle ? `https://www.linkedin.com/in/${q.linkedin_handle}` : null,
            phone_number: null, sources: [{ domain, uri: `https://${domain}/about`, last_seen_on: "2026-12-01" }],
            verification: { date: verified ? new Date().toISOString().slice(0, 10) : null, status: verified ? "valid" : null },
          },
        });
      }

      case "email-verifier": {
        const v = verificationFor(q.email ?? "");
        return json(200, { data: { email: q.email, ...v, webmail: /gmail|yahoo|outlook/.test(q.email ?? "") } });
      }

      case "domain-search": {
        const domain = q.domain || toDomain(q.company ?? "acme");
        if (/^(empty|nothing)/.test(domain)) return json(200, { data: { domain, organization: orgName(domain), emails: [] }, meta: { results: 0 } });
        let people = peopleAt(domain);
        if (q.department) people = people.filter((p) => q.department!.split(",").includes(p.department));
        if (q.seniority) people = people.filter((p) => q.seniority!.split(",").includes(p.seniority));
        const offset = Number(q.offset || 0);
        const limit = Number(q.limit || 10);
        return json(200, {
          data: { domain, organization: orgName(domain), pattern: "{first}.{last}", accept_all: h(domain) % 5 === 0, emails: people.slice(offset, offset + limit) },
          meta: { results: people.length, limit, offset },
        });
      }

      case "combined/find":
        return json(404, { errors: [{ id: "not_found", details: "No person found" }] });

      case "discover": {
        const body = JSON.parse(init.body || "{}") as { query?: string; offset?: number; limit?: number };
        const query = String(body.query || "acme");
        const words = query.toLowerCase().replace(/[^a-z ]/g, "").split(" ").filter((w) => w.length > 3 && !["agencies", "companies", "startups", "with", "working"].includes(w));
        const stems = ["nova", "blue", "bright", "north", "kite", "atlas", "pine", "orbit", "tide", "ember", "lumen", "cedar", "harbor", "swift", "river", "aster", "quill", "maple", "zen", "polar"];
        const seed = words[0] || "acme";
        const total = 37;
        const offset = Number(body.offset || 0);
        const limit = Math.min(Number(body.limit || 100), 100);
        const data = [];
        for (let i = offset; i < Math.min(total, offset + limit); i++) {
          const name = `${stems[i % stems.length]}${seed}${i >= stems.length ? i : ""}`;
          data.push({ domain: `${name}.com`, organization: name.charAt(0).toUpperCase() + name.slice(1), emails_count: { personal: 40 - i, generic: 3, total: 43 - i } });
        }
        const city = query.match(/ in ([A-Z][a-z]+)/)?.[1];
        return json(200, { data, meta: { results: total, limit, offset, filters: { keywords: { include: words.slice(0, 2) }, ...(city ? { headquarters_location: { include: [{ city }] } } : {}) } } });
      }

      default:
        return json(404, { errors: [{ id: "not_found", details: `Unknown endpoint ${endpoint}` }] });
    }
  };
}
