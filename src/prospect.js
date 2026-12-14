// Prospecting: a plain-English request → a stream of people with emails.
//   person   → Email Finder
//   company  → Domain Search at that company, filtered by seniority / department
//   discover → Hunter Discover (free) finds matching companies → Domain Search at each
// A search is a resumable session: "give me 25 more" continues where it stopped, serving people that were
// already paid for (but not shown) before buying new ones.
import { parseIntent, describeIntent, DEPT_LABEL } from './intent.js';
import { resolveLead } from './resolve.js';
import { scoreLead, band, statusOf, titleSimilarity } from './score.js';
import { newId } from './store.js';

const SENIORITY_RANK = { executive: 3, senior: 2, junior: 1 };

/** How relevant is this person to the request (0..1)? Used for ordering, not for the confidence score. */
export function relevance(e, intent) {
  let r = 0;
  const wanted = [...intent.titles, ...intent.titleKeywords];
  if (wanted.length && e.position) r += Math.max(...wanted.map((t) => titleSimilarity(t, e.position))) * 0.6;
  if (intent.seniority.length && e.seniority) r += intent.seniority.includes(e.seniority) ? 0.25 : 0;
  else r += ((SENIORITY_RANK[e.seniority] ?? 0) / 3) * 0.15;
  if (intent.departments.length && e.department && intent.departments.includes(e.department)) r += 0.15;
  return Math.min(1, r);
}

/** Why we trust this email — shown next to the score. */
export function explain(e, verification, acceptAll) {
  const why = [];
  const n = e.sources?.length || e.sourceCount || 0;
  if (n) {
    const latest = [...(e.sources ?? [])].filter(Boolean).sort((a, b) => String(b.last_seen_on).localeCompare(String(a.last_seen_on)))[0];
    why.push(`Found on ${n} public source${n === 1 ? '' : 's'}${latest?.domain ? ` (e.g. ${latest.domain}${latest.last_seen_on ? `, seen ${latest.last_seen_on}` : ''})` : ''}`);
  } else if (e.source_type === 'pattern' || e.provenance === 'pattern') {
    why.push('Built from the company’s email pattern (not seen published)');
  }
  if (e.confidence != null || e.score != null) why.push(`Hunter confidence ${e.confidence ?? e.score}`);
  const vs = verification?.status;
  if (vs === 'valid') why.push(`Mailbox verified${verification.date ? ` on ${verification.date}` : ''}`);
  else if (vs === 'accept_all' || acceptAll) why.push('Catch-all domain: mailbox can’t be confirmed');
  else if (vs === 'invalid') why.push('Verifier says this mailbox does not exist');
  else if (vs) why.push(`Verifier: ${vs}`);
  else why.push('Not verified yet');
  return why;
}

function leadFromSearch(e, org, intent, company) {
  const verification = e.verification?.status ? { status: e.verification.status, date: e.verification.date, fromFinder: true } : null;
  const confidence = scoreLead({ emailScore: e.confidence ?? null, verification });
  return {
    id: e.value,
    email: e.value,
    firstName: e.first_name ?? '',
    lastName: e.last_name ?? '',
    fullName: [e.first_name, e.last_name].filter(Boolean).join(' '),
    title: e.position ?? '',
    seniority: e.seniority ?? '',
    department: e.department ?? '',
    company: org.organization || company.organization || '',
    domain: org.domain || company.domain || '',
    linkedinUrl: e.linkedin ?? '',
    phone: e.phone_number ?? '',
    emailScore: e.confidence ?? null,
    verification,
    acceptAll: Boolean(org.accept_all),
    confidence,
    band: band(confidence),
    status: statusOf({ email: e.value, verification }),
    relevance: relevance(e, intent),
    why: explain(e, verification, org.accept_all),
    sources: (e.sources ?? []).slice(0, 5).map((s) => ({ domain: s.domain, uri: s.uri, lastSeen: s.last_seen_on })),
    source: 'hunter:domain-search',
  };
}

export function createProspector({ hunter, store, maxCreditsPerRun = Number(process.env.MAX_CREDITS_PER_SEARCH ?? 30) }) {
  const sessions = new Map(); // id → live session (cursor state)

  function persist(session) {
    const db = store.db;
    const row = {
      id: session.id, query: session.query, intent: session.intent, chips: describeIntent(session.intent),
      createdAt: session.createdAt, updatedAt: new Date().toISOString(),
      shown: session.shown, creditsSpent: session.creditsSpent, companiesSearched: session.companies.filter((c) => c.searched).length,
      hunterFilters: session.hunterFilters ?? null, leads: session.leads,
      cursor: { companies: session.companies, companyIdx: session.companyIdx, discoverOffset: session.discoverOffset, discoverTotal: session.discoverTotal, reserve: session.reserve, exhausted: session.exhausted, perCompanyOffset: session.perCompanyOffset },
    };
    const i = db.searches.findIndex((s) => s.id === session.id);
    if (i >= 0) db.searches[i] = row; else db.searches.unshift(row);
    db.searches = db.searches.slice(0, 200);
    store.save();
  }

  function load(id) {
    if (sessions.has(id)) return sessions.get(id);
    const row = store.db.searches.find((s) => s.id === id);
    if (!row) return null;
    const s = {
      id: row.id, query: row.query, intent: row.intent, createdAt: row.createdAt, shown: row.shown, creditsSpent: row.creditsSpent,
      hunterFilters: row.hunterFilters, leads: row.leads ?? [], seen: new Set((row.leads ?? []).map((l) => l.email)), ...row.cursor,
    };
    sessions.set(id, s);
    return s;
  }

  function start(query, overrides = {}) {
    const intent = { ...parseIntent(query), ...overrides };
    const session = {
      id: newId('srch'), query, intent, createdAt: new Date().toISOString(), shown: 0, creditsSpent: 0,
      companies: intent.company ? [{ domain: intent.company.domain, name: intent.company.name, searched: false }] : [],
      companyIdx: 0, discoverOffset: 0, discoverTotal: null, reserve: [], exhausted: false, perCompanyOffset: {},
      leads: [], seen: new Set(),
    };
    sessions.set(session.id, session);
    return session;
  }

  /**
   * Produce up to `count` new people for a session. emit(event) streams progress:
   *   {type:'intent'} {type:'company'} {type:'lead'} {type:'note'} {type:'done'}
   */
  async function run(session, count, emit) {
    const { intent } = session;
    const before = hunter.stats.credits;
    let produced = 0;
    const budgetLeft = () => maxCreditsPerRun - (hunter.stats.credits - before);
    const known = knownContacts(store);

    const push = (lead, company) => {
      if (session.seen.has(lead.email)) return false;
      session.seen.add(lead.email);
      const k = known.get(lead.email);
      if (k) { lead.contactId = k.id; lead.inLists = k.lists; lead.stage = k.stage; }
      lead.searchId = session.id;
      lead.companyInfo = company ? { domain: company.domain, organization: company.organization, size: company.emails_count?.total ?? null } : null;
      session.leads.push(lead);
      session.shown++;
      produced++;
      emit({ type: 'lead', lead });
      return true;
    };

    emit({ type: 'intent', searchId: session.id, intent, chips: describeIntent(intent), hunterFilters: session.hunterFilters ?? null });

    // 0) Already-paid people from earlier runs come first (free).
    if (session.reserve.length && intent.kind !== 'person') {
      session.reserve.sort((a, b) => (b.relevance - a.relevance) || (b.confidence - a.confidence));
      while (produced < count && session.reserve.length) {
        const { lead, company } = session.reserve.shift();
        push(lead, company);
      }
      if (produced) emit({ type: 'note', text: `${produced} from companies already searched (no extra credits)` });
    }

    try {
      if (intent.kind === 'person') {
        if (!session.exhausted) {
          const lead = await resolveLead(intent.person, hunter, { verify: true });
          session.exhausted = true;
          if (lead.email) {
            lead.id = lead.email;
            lead.why = explain({ score: lead.emailScore, sourceCount: lead.sourceCount }, lead.verification, lead.acceptAll);
            lead.relevance = 1;
            push(lead, null);
          } else {
            emit({ type: 'note', text: lead.notes?.[0] || 'No email found for this person' });
          }
        }
      } else {
        const perCompany = intent.kind === 'company' ? count : (intent.perCompany || 3);
        let attempts = 0;
        while (produced < count && !session.exhausted && attempts < 60) {
          attempts++;
          if (budgetLeft() < 1) { emit({ type: 'note', text: `Stopped at the ${maxCreditsPerRun}-credit limit for one search. Ask for more to continue.` }); break; }

          // Need another company?
          if (session.companyIdx >= session.companies.length) {
            if (intent.kind === 'company' || !(await discoverMore(session, emit))) { session.exhausted = true; break; }
          }
          const company = session.companies[session.companyIdx];
          const got = await searchCompany(session, company, emit);
          if (!got) { session.companyIdx++; continue; }

          const fresh = got.filter((g) => !session.seen.has(g.lead.email))
            .sort((a, b) => (b.lead.relevance - a.lead.relevance) || (b.lead.confidence - a.lead.confidence));
          const take = Math.min(perCompany, count - produced);
          let n = 0;
          for (const g of fresh) {
            if (n < take && push(g.lead, g.company)) n++;
            else if (!session.seen.has(g.lead.email) && !session.reserve.some((r) => r.lead.email === g.lead.email)) session.reserve.push(g);
          }
          emit({ type: 'company', company: { ...publicCompany(company), status: 'done', shown: n } });

          // Single-company mode: page deeper in the same company; discover mode: move on to the next company.
          if (intent.kind === 'company' && got.more) continue;
          session.companyIdx++;
          if (intent.kind === 'company' && !got.more) { session.exhausted = true; }
        }
      }
    } catch (err) {
      emit({ type: 'error', error: err.message, status: err.status ?? null });
    }

    const spent = hunter.stats.credits - before;
    session.creditsSpent += spent;
    persist(session);
    emit({
      type: 'done', searchId: session.id, produced, total: session.shown, creditsSpent: spent,
      reserve: session.reserve.length, hasMore: !session.exhausted || session.reserve.length > 0,
      companiesSearched: session.companies.filter((c) => c.searched).length,
    });
  }

  async function discoverMore(session, emit) {
    const { intent } = session;
    if (session.discoverTotal !== null && session.discoverOffset >= session.discoverTotal) return false;
    const limit = 25;
    const r = await hunter.discover({ query: intent.discoverQuery, limit, offset: session.discoverOffset });
    const list = r.data ?? [];
    session.discoverTotal = r.meta?.results ?? list.length;
    session.discoverOffset += limit;
    if (r.meta?.filters && !session.hunterFilters) {
      session.hunterFilters = r.meta.filters;
      emit({ type: 'filters', hunterFilters: r.meta.filters, totalCompanies: session.discoverTotal });
    }
    const fresh = list.filter((c) => (c.emails_count?.personal ?? 1) > 0 && !session.companies.some((x) => x.domain === c.domain));
    if (intent.companyCount) {
      const room = intent.companyCount * 3 - session.companies.length; // allow some misses beyond the requested number
      fresh.splice(Math.max(0, room));
    }
    for (const c of fresh) {
      session.companies.push({ domain: c.domain, organization: c.organization, emails_count: c.emails_count, searched: false });
      emit({ type: 'company', company: { ...publicCompany(c), status: 'queued' } });
    }
    return fresh.length > 0;
  }

  /** One Domain Search page at a company with the intent's filters. Returns [{lead, company}] or null. */
  async function searchCompany(session, company, emit) {
    const { intent } = session;
    emit({ type: 'company', company: { ...publicCompany(company), status: 'searching' } });
    const key = company.domain || company.name;
    const offset = session.perCompanyOffset[key] ?? 0;
    const params = {
      ...(company.domain ? { domain: company.domain } : { company: company.name }),
      type: 'personal', limit: 10, offset,
      seniority: intent.seniority.join(',') || undefined,
      department: intent.departments.join(',') || undefined,
    };
    let r = await hunter.domainSearch(params);
    let relaxed = false;
    // Strict filters found nobody: relax department (seniority is what people usually care about most). No credit is spent on empty results.
    if (!(r.data?.emails?.length) && params.department && params.seniority && offset === 0) {
      r = await hunter.domainSearch({ ...params, department: undefined });
      if (r.data?.emails?.length) {
        relaxed = true;
        const teams = intent.departments.map((d) => DEPT_LABEL[d] ?? d).join(' / ');
        emit({ type: 'note', text: `${r.data.organization || key}: no one listed in ${teams}, so showing other ${intent.seniority.join('/')} people (marked “Broader match”)` });
      }
    }
    company.searched = true;
    const d = r.data ?? {};
    company.domain ||= d.domain;
    company.organization ||= d.organization;
    company.pattern = d.pattern ?? null;
    company.acceptAll = d.accept_all ?? null;
    const emails = d.emails ?? [];
    session.perCompanyOffset[key] = offset + emails.length;
    if (!emails.length) {
      emit({ type: 'company', company: { ...publicCompany(company), status: 'empty' } });
      return null;
    }
    const total = r.meta?.results ?? emails.length;
    const out = emails.filter((e) => e.value).map((e) => {
      const lead = leadFromSearch(e, d, intent, company);
      if (relaxed) { lead.broaderMatch = true; lead.relevance = Math.max(0, lead.relevance - 0.5); }
      return { lead, company: publicCompany(company) };
    });
    out.more = offset + emails.length < total;
    return out;
  }

  return { start, run, load, sessions };
}

function publicCompany(c) {
  return { domain: c.domain, organization: c.organization || c.name || c.domain, size: c.emails_count?.total ?? null, pattern: c.pattern ?? null, acceptAll: c.acceptAll ?? null };
}

function knownContacts(store) {
  const db = store.db;
  const listsById = new Map(db.lists.map((l) => [l.id, l.name]));
  const byContact = new Map();
  for (const m of db.memberships) {
    if (!byContact.has(m.contactId)) byContact.set(m.contactId, []);
    byContact.get(m.contactId).push(listsById.get(m.listId));
  }
  return new Map(db.contacts.map((c) => [c.email, { id: c.id, stage: c.stage, lists: (byContact.get(c.id) ?? []).filter(Boolean) }]));
}
