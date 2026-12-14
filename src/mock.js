// A fake Hunter API (deterministic) so the app can be developed and demoed without spending credits.
import { createHash } from 'node:crypto';

const h = (s) => parseInt(createHash('md5').update(String(s)).digest('hex').slice(0, 8), 16);

const PEOPLE = [
  ['Maya', 'Chen', 'Chief Executive Officer', 'executive', 'executive'],
  ['Daniel', 'Okafor', 'VP of Sales', 'executive', 'sales'],
  ['Priya', 'Raman', 'Head of Marketing', 'executive', 'marketing'],
  ['Tom', 'Becker', 'Chief Technology Officer', 'executive', 'it'],
  ['Lucia', 'Alvarez', 'Director of Engineering', 'senior', 'it'],
  ['Sam', 'Whitfield', 'Account Executive', 'junior', 'sales'],
  ['Hannah', 'Kim', 'Product Manager', 'senior', 'management'],
  ['Omar', 'Haddad', 'Head of People', 'senior', 'hr'],
  ['Grace', 'Liu', 'Finance Manager', 'senior', 'finance'],
  ['Ben', 'Carter', 'Software Engineer', 'junior', 'it'],
];

const orgName = (domain) => {
  const base = domain.split('.')[0];
  return base.charAt(0).toUpperCase() + base.slice(1);
};
const toDomain = (company) => `${String(company).toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;

function verificationFor(email) {
  const n = h(email) % 10;
  if (/invalid|noreply/.test(email)) return { status: 'invalid', score: 0, result: 'undeliverable' };
  if (n < 6) return { status: 'valid', score: 90 + (n % 10), result: 'deliverable' };
  if (n < 8) return { status: 'accept_all', score: 60 + n, result: 'risky', accept_all: true };
  return { status: 'unknown', score: 40, result: 'risky' };
}

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

export function createMockFetch({ latencyMs = 150 } = {}) {
  return async function mockFetch(url, init = {}) {
    await new Promise((r) => setTimeout(r, latencyMs));
    const u = new URL(url);
    const endpoint = u.pathname.replace(/^\/v2\//, '');
    const q = Object.fromEntries(u.searchParams);

    switch (endpoint) {
      case 'account':
        return json(200, { data: { plan_name: 'Mock', requests: { credits: { used: 0, available: 1000, remaining: 1000 } } } });

      case 'email-finder': {
        let first = q.first_name, last = q.last_name;
        if (q.full_name) [first, last] = [q.full_name.split(' ')[0], q.full_name.split(' ').slice(-1)[0]];
        if (q.linkedin_handle) {
          const parts = q.linkedin_handle.split('-').filter((p) => /^[a-z]+$/i.test(p));
          [first, last] = [parts[0] ?? 'alex', parts[1] ?? 'morgan'];
          if (/^(nobody|ghost)/.test(q.linkedin_handle)) return json(200, { data: { email: null, score: null } });
        }
        const domain = q.domain || (q.company ? toDomain(q.company) : `${(q.linkedin_handle || 'acme').split('-')[0]}co.com`);
        if (/^(unknown|nobody)/i.test(first ?? '')) return json(200, { data: { email: null, score: null, domain } });
        const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);
        const email = `${first}.${last}@${domain}`.toLowerCase();
        const p = PEOPLE[h(email) % PEOPLE.length];
        const ver = verificationFor(email);
        return json(200, {
          data: {
            first_name: cap(first), last_name: cap(last), email, score: 55 + (h(email) % 45), domain,
            accept_all: ver.status === 'accept_all', position: p[2], company: orgName(domain),
            linkedin_url: q.linkedin_handle ? `https://www.linkedin.com/in/${q.linkedin_handle}` : null,
            phone_number: null, sources: [{ domain }],
            verification: { date: ver.status === 'valid' && h(email) % 2 ? new Date().toISOString().slice(0, 10) : null, status: ver.status === 'valid' && h(email) % 2 ? 'valid' : null },
          },
        });
      }

      case 'email-verifier': {
        const v = verificationFor(q.email);
        return json(200, { data: { email: q.email, ...v, webmail: /gmail|yahoo|outlook/.test(q.email) } });
      }

      case 'domain-search': {
        const domain = q.domain || toDomain(q.company);
        if (/^(empty|nothing)/.test(domain)) return json(200, { data: { domain, organization: orgName(domain), emails: [] }, meta: { results: 0 } });
        let people = PEOPLE.map(([f, l, pos, sen, dep]) => ({
          value: `${f}.${l}@${domain}`.toLowerCase(), type: 'personal', confidence: 60 + (h(f + domain) % 40),
          first_name: f, last_name: l, position: pos, seniority: sen, department: dep,
          linkedin: `https://www.linkedin.com/in/${f}-${l}`.toLowerCase(), phone_number: null, sources: [{ domain }],
          verification: { status: h(l + domain) % 3 === 0 ? 'valid' : null, date: null },
        }));
        if (q.department) people = people.filter((p) => q.department.split(',').includes(p.department));
        if (q.seniority) people = people.filter((p) => q.seniority.split(',').includes(p.seniority));
        const offset = Number(q.offset || 0);
        const limit = Number(q.limit || 10);
        return json(200, {
          data: { domain, organization: orgName(domain), pattern: '{first}.{last}', accept_all: false, emails: people.slice(offset, offset + limit) },
          meta: { results: people.length, limit, offset },
        });
      }

      case 'people/find':
      case 'combined/find': {
        const email = q.email ?? '';
        if (!email || h(email) % 5 === 0) return json(404, { errors: [{ id: 'not_found', code: 404, details: 'No person found' }] });
        const [local, domain] = email.split('@');
        const [f, l] = local.split('.');
        const p = PEOPLE[h(email) % PEOPLE.length];
        const person = {
          name: { fullName: `${f} ${l ?? ''}`.trim(), givenName: f, familyName: l ?? '' }, email,
          location: 'San Francisco, CA, US', employment: { domain, name: orgName(domain), title: p[2], role: p[4], seniority: p[3] },
          linkedin: { handle: `${f}-${l}` },
        };
        const company = { name: orgName(domain), domain, description: `${orgName(domain)} builds things.`, category: { industry: 'Software' }, metrics: { employees: '51-200' }, location: 'San Francisco, CA', foundedYear: 2015 };
        return json(200, { data: endpoint === 'combined/find' ? { person, company } : person });
      }

      case 'discover': {
        const body = JSON.parse(init.body || '{}');
        const words = String(body.query || 'acme').toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter((w) => w.length > 3 && !['agencies', 'companies', 'startups', 'with', 'working'].includes(w));
        const stems = ['nova', 'blue', 'bright', 'north', 'kite', 'atlas', 'pine', 'orbit', 'tide', 'ember', 'lumen', 'cedar', 'harbor', 'swift', 'river', 'aster', 'quill', 'maple', 'zen', 'polar'];
        const seed = words[0] || 'acme';
        const total = 37;
        const offset = Number(body.offset || 0);
        const limit = Math.min(Number(body.limit || 100), 100);
        const data = [];
        for (let i = offset; i < Math.min(total, offset + limit); i++) {
          const name = `${stems[i % stems.length]}${seed}${i >= stems.length ? i : ''}`;
          data.push({ domain: `${name}.com`, organization: name.charAt(0).toUpperCase() + name.slice(1), emails_count: { personal: 40 - i, generic: 3, total: 43 - i } });
        }
        return json(200, { data, meta: { results: total, limit, offset, params: { query: body.query }, filters: { keywords: { include: words.slice(0, 2) }, ...(/ in ([A-Z][a-z]+)/.test(body.query) ? { headquarters_location: { include: [{ city: body.query.match(/ in ([A-Z][a-z]+)/)[1] }] } } : {}) } } });
      }

      case 'companies/find': {
        const domain = q.domain;
        return json(200, { data: { name: orgName(domain), domain, description: `${orgName(domain)} builds things.`, category: { industry: 'Software' }, metrics: { employees: '51-200' }, location: 'San Francisco, CA', foundedYear: 2015 } });
      }

      default:
        return json(404, { errors: [{ id: 'not_found', details: `Unknown endpoint ${endpoint}` }] });
    }
  };
}
