// The lead-resolution pipeline: partial input → Hunter lookups → verified, scored lead.
import { planFor } from './normalize.js';
import { scoreLead, band, statusOf, titleSimilarity, companyMatches, TITLE_MATCH } from './score.js';

const pick = (...vals) => vals.find((v) => v !== undefined && v !== null && v !== '') ?? '';

function blankLead(input, index) {
  return {
    index,
    input: input.raw ?? input,
    firstName: input.firstName,
    lastName: input.lastName,
    fullName: input.fullName,
    title: input.title,
    company: input.company,
    domain: input.domain,
    email: input.email,
    linkedinUrl: input.linkedinUrl,
    phone: '',
    location: '',
    seniority: '',
    department: '',
    emailScore: null,
    verification: null,
    confidence: 0,
    band: 'none',
    status: 'not_found',
    strategy: null,
    source: null,
    notes: [],
    error: null,
  };
}

function applyFinder(lead, d) {
  lead.email = d.email;
  lead.firstName = pick(d.first_name, lead.firstName);
  lead.lastName = pick(d.last_name, lead.lastName);
  lead.fullName = `${lead.firstName} ${lead.lastName}`.trim() || lead.fullName;
  lead.hunterTitle = d.position || '';
  lead.title = pick(d.position, lead.title);
  lead.company = pick(d.company, lead.company);
  lead.domain = pick(d.domain, lead.domain);
  lead.linkedinUrl = pick(d.linkedin_url, lead.linkedinUrl);
  lead.phone = pick(d.phone_number, lead.phone);
  lead.emailScore = d.score ?? null;
  lead.sourceCount = d.sources?.length ?? 0;
  if (d.accept_all) lead.acceptAll = true;
  if (d.verification?.status) lead.finderVerification = d.verification;
}

function applySearchEmail(lead, e, org) {
  lead.email = e.value;
  lead.firstName = pick(e.first_name, lead.firstName);
  lead.lastName = pick(e.last_name, lead.lastName);
  lead.fullName = `${lead.firstName} ${lead.lastName}`.trim() || lead.fullName;
  lead.hunterTitle = e.position || '';
  lead.title = pick(e.position, lead.title);
  lead.company = pick(org?.organization, lead.company);
  lead.domain = pick(org?.domain, lead.domain);
  lead.linkedinUrl = pick(e.linkedin, lead.linkedinUrl);
  lead.phone = pick(e.phone_number, lead.phone);
  lead.seniority = e.seniority || '';
  lead.department = e.department || '';
  lead.emailScore = e.confidence ?? null;
  lead.sourceCount = e.sources?.length ?? 0;
  if (e.verification?.status) lead.finderVerification = e.verification;
}

function applyPerson(lead, p) {
  if (!p) return;
  lead.firstName = pick(lead.firstName, p.name?.givenName);
  lead.lastName = pick(lead.lastName, p.name?.familyName);
  lead.fullName = pick(lead.fullName, p.name?.fullName);
  const emp = p.employment ?? {};
  if (emp.title) lead.hunterTitle ||= emp.title;
  lead.title = pick(lead.title, emp.title);
  lead.company = pick(lead.company, emp.name);
  lead.domain = pick(lead.domain, emp.domain);
  lead.seniority = pick(lead.seniority, emp.seniority);
  lead.department = pick(lead.department, emp.role);
  lead.location = pick(lead.location, p.location);
  if (p.linkedin?.handle) lead.linkedinUrl ||= `https://www.linkedin.com/in/${p.linkedin.handle}`;
}

/** Use the finder's embedded verification if it is recent and conclusive (saves a verifier credit). */
function trustedFinderVerification(v, maxAgeDays = 90) {
  if (!v || v.status !== 'valid' || !v.date) return null;
  const age = (Date.now() - new Date(v.date).getTime()) / 86400000;
  return age <= maxAgeDays ? { status: 'valid', score: null, date: v.date, fromFinder: true } : null;
}

/** Choose the best domain-search result for a title. */
export function bestTitleMatch(emails, title) {
  let best = null;
  for (const e of emails) {
    if (!e.position) continue;
    const sim = titleSimilarity(title, e.position);
    if (sim >= TITLE_MATCH && (!best || sim > best.sim || (sim === best.sim && (e.confidence ?? 0) > (best.e.confidence ?? 0)))) {
      best = { e, sim };
    }
  }
  return best;
}

/**
 * Resolve one normalized input into a lead.
 * @param {object} opts { verify=true, enrich=false }
 */
export async function resolveLead(input, hunter, opts = {}, index = 0) {
  const { verify = true, enrich = false } = opts;
  const lead = blankLead(input, index);
  const plan = planFor(input, { verify, enrich });
  lead.strategy = plan.strategy;
  let identityPenalty = 0;

  try {
    switch (plan.strategy) {
      case 'needs-input':
        lead.status = 'needs_input';
        lead.notes.push(plan.reason);
        return lead;

      case 'verify-email':
        lead.source = 'provided';
        if (!input.fullName && !enrich) lead.notes.push('Turn on enrichment to fill in name and title for this email');
        break;

      case 'email-finder':
      case 'linkedin-finder': {
        const params = {};
        if (plan.strategy === 'email-finder') {
          if (input.domain) params.domain = input.domain; else params.company = input.company;
          if (input.firstName && input.lastName) { params.first_name = input.firstName; params.last_name = input.lastName; }
          else params.full_name = input.fullName;
        } else {
          params.linkedin_handle = input.linkedinHandle;
        }
        let r = await hunter.emailFinder(params);
        // Name+company missed but we have a LinkedIn handle — try that too.
        if (!r.data?.email && plan.strategy === 'email-finder' && input.linkedinHandle) {
          r = await hunter.emailFinder({ linkedin_handle: input.linkedinHandle });
        }
        if (r.status === 451) lead.notes.push('Person asked Hunter not to process their data');
        if (!r.data?.email) {
          lead.status = 'not_found';
          lead.notes.push('No email found by Hunter');
          return lead;
        }
        applyFinder(lead, r.data);
        lead.source = 'hunter:email-finder';
        break;
      }

      case 'title-at-company': {
        const r = await hunter.domainSearch({
          ...(input.domain ? { domain: input.domain } : { company: input.company }),
          type: 'personal',
          limit: 10,
        });
        const emails = r.data?.emails ?? [];
        const best = bestTitleMatch(emails, input.title);
        if (!best) {
          lead.status = 'not_found';
          lead.domain ||= r.data?.domain ?? '';
          lead.notes.push(emails.length
            ? `No one matching "${input.title}" among ${emails.length} people found at ${r.data?.organization || input.company || input.domain}`
            : 'Hunter has no people for this company');
          return lead;
        }
        applySearchEmail(lead, best.e, r.data);
        lead.source = 'hunter:domain-search';
        lead.notes.push(`Matched by title (${Math.round(best.sim * 100)}% overlap) — confirm this is the right person`);
        identityPenalty += best.sim >= 0.99 ? 10 : 20;
        break;
      }
    }

    // Verification.
    if (lead.email && verify) {
      const trusted = trustedFinderVerification(lead.finderVerification);
      if (trusted) {
        lead.verification = trusted;
      } else {
        const v = await hunter.emailVerifier(lead.email);
        if (v.data) {
          lead.verification = { status: v.data.status, score: v.data.score ?? null, result: v.data.result ?? null };
          if (v.data.accept_all) lead.acceptAll = true;
          if (v.data.webmail) lead.notes.push('Personal webmail address');
        }
      }
    } else if (lead.finderVerification?.status) {
      lead.verification = { status: lead.finderVerification.status, score: null, fromFinder: true };
    }

    if (lead.acceptAll || lead.verification?.status === 'accept_all') {
      lead.notes.push('Catch-all domain: the server accepts any address, so this email can’t be fully confirmed');
    }

    // Enrichment — fills title/company/location gaps and lets us cross-check identity.
    if (lead.email && enrich) {
      const p = await hunter.combinedEnrich(lead.email);
      if (p.data) {
        applyPerson(lead, p.data.person ?? p.data);
        lead.companyInfo = p.data.company ? summarizeCompany(p.data.company) : null;
      } else {
        lead.notes.push('No enrichment profile');
      }
    }

    // Identity checks against what the user supplied.
    if (input.title && lead.hunterTitle && titleSimilarity(input.title, lead.hunterTitle) < TITLE_MATCH && plan.strategy !== 'title-at-company') {
      lead.notes.push(`Title differs — you had “${input.title}”, Hunter has “${lead.hunterTitle}” (may have changed roles)`);
      lead.title = lead.hunterTitle;
      lead.titleOnFile = input.title;
      identityPenalty += 10;
    }
    if (input.company && lead.company && companyMatches(input.company, lead.company) === false
        && !(input.domain && lead.domain === input.domain)) {
      lead.notes.push(`Company differs — you had “${input.company}”, Hunter has “${lead.company}”`);
      identityPenalty += 15;
    }
  } catch (err) {
    lead.error = err.message;
    lead.status = 'error';
    lead.notes.push(err.message);
    return lead;
  }

  lead.confidence = scoreLead({
    emailScore: lead.emailScore,
    verification: lead.verification,
    provided: lead.source === 'provided',
    identityPenalty,
  });
  lead.band = band(lead.confidence);
  lead.status = statusOf(lead);
  delete lead.finderVerification;
  return lead;
}

export function summarizeCompany(c) {
  if (!c) return null;
  return {
    name: c.name ?? '',
    domain: c.domain ?? '',
    industry: c.category?.industry ?? c.category?.sector ?? '',
    employees: c.metrics?.employees ?? c.metrics?.employeesRange ?? '',
    location: c.location ?? [c.geo?.city, c.geo?.country].filter(Boolean).join(', '),
    description: c.description ?? '',
    linkedin: c.linkedin?.handle ? `https://www.linkedin.com/${c.linkedin.handle}` : '',
    foundedYear: c.foundedYear ?? '',
  };
}

/** Resolve many inputs with bounded concurrency; onResult fires as each one finishes. */
export async function resolveMany(inputs, hunter, opts = {}, { concurrency = 3, onResult } = {}) {
  const results = new Array(inputs.length);
  let next = 0;
  async function worker() {
    while (next < inputs.length) {
      const i = next++;
      results[i] = await resolveLead(inputs[i], hunter, opts, i);
      onResult?.(results[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, inputs.length) }, worker));
  return results;
}

/**
 * Company mode: who can I reach at this company?
 * @param {object} q { domain|company, department, seniority, title, limit, offset, verify, enrich }
 */
export async function searchCompany(q, hunter) {
  const params = {
    ...(q.domain ? { domain: q.domain } : { company: q.company }),
    type: 'personal',
    limit: q.limit ?? 10,
    offset: q.offset ?? 0,
    department: q.department || undefined,
    seniority: q.seniority || undefined,
  };
  const r = await hunter.domainSearch(params);
  const d = r.data ?? {};
  let leads = (d.emails ?? []).map((e, i) => {
    const lead = blankLead({ raw: { company: q.company || q.domain } }, i);
    applySearchEmail(lead, e, d);
    lead.source = 'hunter:domain-search';
    lead.strategy = 'company-search';
    if (e.verification?.status) lead.verification = { status: e.verification.status, score: null, fromFinder: true };
    if (q.title) lead.titleMatch = Math.max(titleSimilarity(q.title, e.position), titleSimilarity(q.title, e.department));
    return lead;
  });

  if (q.title) {
    leads = leads.filter((l) => l.titleMatch >= TITLE_MATCH).sort((a, b) => b.titleMatch - a.titleMatch);
  }

  if (q.verify) {
    for (const lead of leads) {
      if (lead.verification?.status === 'valid') continue;
      const v = await hunter.emailVerifier(lead.email);
      if (v.data) lead.verification = { status: v.data.status, score: v.data.score ?? null };
    }
  }

  for (const lead of leads) {
    lead.confidence = scoreLead({ emailScore: lead.emailScore, verification: lead.verification });
    lead.band = band(lead.confidence);
    lead.status = statusOf(lead);
    delete lead.finderVerification;
  }

  let company = null;
  if (q.enrich && (d.domain || q.domain)) {
    const c = await hunter.companyEnrich(d.domain || q.domain);
    company = summarizeCompany(c.data);
  }

  return {
    organization: d.organization ?? q.company ?? '',
    domain: d.domain ?? q.domain ?? '',
    pattern: d.pattern ?? null,
    acceptAll: d.accept_all ?? null,
    total: r.meta?.results ?? leads.length,
    offset: params.offset,
    limit: params.limit,
    leads,
    company,
  };
}

/** Columns for CSV export, shared by CLI and UI server. */
export const LEAD_COLUMNS = [
  ['first_name', (l) => l.firstName],
  ['last_name', (l) => l.lastName],
  ['full_name', (l) => l.fullName],
  ['title', (l) => l.title],
  ['company', (l) => l.company],
  ['domain', (l) => l.domain],
  ['email', (l) => l.email],
  ['confidence', (l) => l.confidence],
  ['confidence_band', (l) => l.band],
  ['status', (l) => l.status],
  ['verification', (l) => l.verification?.status ?? ''],
  ['linkedin_url', (l) => l.linkedinUrl],
  ['phone', (l) => l.phone],
  ['location', (l) => l.location],
  ['seniority', (l) => l.seniority],
  ['department', (l) => l.department],
  ['source', (l) => l.source],
  ['notes', (l) => (l.notes ?? []).join(' | ')],
];
