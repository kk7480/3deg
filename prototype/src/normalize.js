// Turn messy, partial contact rows into structured lookup inputs.
import { parseCsv } from './csv.js';

const FIELD_ALIASES = {
  fullName: ['name', 'full name', 'fullname', 'contact', 'contact name', 'person', 'lead', 'lead name'],
  firstName: ['first name', 'firstname', 'first', 'given name', 'fname'],
  lastName: ['last name', 'lastname', 'last', 'surname', 'family name', 'lname'],
  title: ['title', 'job title', 'position', 'role', 'designation', 'job', 'headline'],
  company: ['company', 'company name', 'organization', 'organisation', 'org', 'employer', 'account', 'account name', 'business'],
  domain: ['domain', 'website', 'company website', 'company domain', 'company url', 'site', 'web', 'homepage'],
  linkedin: ['linkedin', 'linkedin url', 'linkedin profile', 'linkedin link', 'li', 'li url', 'linkedin handle'],
  email: ['email', 'email address', 'e mail', 'mail', 'work email', 'business email'],
  profileUrl: ['url', 'profile', 'profile url', 'profile link', 'profile page', 'link', 'source url', 'bio'],
};

const HEADER_LOOKUP = new Map();
for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
  for (const a of aliases) HEADER_LOOKUP.set(a, field);
}

export const normHeader = (h) => String(h).toLowerCase().replace(/[_\-.:]+/g, ' ').replace(/\s+/g, ' ').trim();

// Hosts that identify a person's profile, not their employer — never use as company domain.
const NON_COMPANY_HOSTS = new Set([
  'linkedin.com', 'twitter.com', 'x.com', 'facebook.com', 'instagram.com', 'github.com', 'medium.com',
  'crunchbase.com', 'angel.co', 'wellfound.com', 'youtube.com', 'tiktok.com', 'substack.com',
  'google.com', 'bit.ly', 'linktr.ee', 'about.me', 'zoominfo.com', 'apollo.io', 'rocketreach.co',
]);

const WEBMAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'gmx.de',
  'yandex.com', 'mail.com', 'zoho.com', 'qq.com', '163.com', 'fastmail.com', 'hey.com',
]);

const EMAIL_RE = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i;
const DOMAIN_RE = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const LINKEDIN_RE = /linkedin\.com\/(?:mwlite\/)?in\/([^/?#\s]+)/i;

const TITLE_WORDS = /\b(ceo|cto|cfo|coo|cmo|cro|cio|ciso|cpo|vp|svp|evp|avp|chief|president|founder|co-?founder|owner|partner|director|head|manager|lead|engineer|developer|architect|officer|principal|analyst|consultant|specialist|executive|associate|counsel|recruiter|designer|scientist|sales|marketing|product|operations|hr|people|talent|growth|account|business development|bdr|sdr|ae|gm|general manager|chairman|board|advisor|investor|editor|producer|attorney|professor)\b/i;

const HONORIFICS = /^(mr|mrs|ms|miss|dr|prof|sir|madam|mx)\.?$/i;
const SUFFIXES = /^(jr|sr|ii|iii|iv|phd|ph\.d|md|mba|cpa|esq|pmp|cfa|pe)\.?$/i;

export function hostOf(value) {
  if (!value) return null;
  let v = String(value).trim();
  if (!/^[a-z]+:\/\//i.test(v)) v = `https://${v}`;
  try {
    const host = new URL(v).hostname.toLowerCase().replace(/^www\d?\./, '');
    return DOMAIN_RE.test(host) ? host : null;
  } catch {
    return null;
  }
}

const baseHost = (host) => host.split('.').slice(-2).join('.');
export const isNonCompanyHost = (host) => NON_COMPANY_HOSTS.has(host) || NON_COMPANY_HOSTS.has(baseHost(host));
export const isWebmail = (domain) => WEBMAIL.has(String(domain).toLowerCase());

export function linkedinHandleOf(value) {
  if (!value) return null;
  const m = String(value).match(LINKEDIN_RE);
  if (m) {
    try { return decodeURIComponent(m[1]).replace(/\/$/, ''); } catch { return m[1]; }
  }
  return null;
}

export function splitName(full) {
  if (!full) return { firstName: '', lastName: '' };
  // Drop credentials after a comma ("Jane Doe, PhD") and parentheticals ("Jane (JD) Doe").
  let s = String(full).replace(/\([^)]*\)/g, ' ').replace(/"[^"]*"/g, ' ');
  const [main, ...rest] = s.split(',');
  if (rest.length && rest.every((r) => SUFFIXES.test(r.trim()) || r.trim() === '')) s = main;
  const parts = s.split(/\s+/).filter(Boolean).filter((p) => !HONORIFICS.test(p) && !SUFFIXES.test(p.replace(/,$/, '')));
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts[parts.length - 1] };
}

const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());

/** Classify a single free-form value. */
function classifyValue(v) {
  if (EMAIL_RE.test(v)) return 'email';
  if (LINKEDIN_RE.test(v)) return 'linkedin';
  if (/^https?:\/\//i.test(v) || /^www\./i.test(v)) return 'url';
  if (DOMAIN_RE.test(v) && !/\s/.test(v)) return 'url';
  return 'text';
}

/**
 * Build a normalized lookup input from a record of named fields
 * (keys may be any of FIELD_ALIASES' canonical names).
 */
export function normalizeRecord(rec, raw = rec) {
  const out = {
    fullName: clean(rec.fullName),
    firstName: clean(rec.firstName),
    lastName: clean(rec.lastName),
    title: clean(rec.title),
    company: clean(rec.company),
    domain: '',
    email: '',
    linkedinHandle: '',
    linkedinUrl: '',
    profileUrl: '',
    raw,
  };

  // Any field may contain a URL / email that belongs elsewhere — route by content.
  const urlish = [rec.domain, rec.linkedin, rec.profileUrl, rec.email].map(clean).filter(Boolean);
  for (const v of urlish) {
    const kind = classifyValue(v);
    if (kind === 'email' && !out.email) out.email = v.toLowerCase();
    else if (kind === 'linkedin' && !out.linkedinHandle) {
      out.linkedinHandle = linkedinHandleOf(v);
      out.linkedinUrl = `https://www.linkedin.com/in/${out.linkedinHandle}`;
    } else if (kind === 'url') {
      const host = hostOf(v);
      if (host && !isNonCompanyHost(host)) { if (!out.domain) out.domain = host; }
      else if (!out.profileUrl) out.profileUrl = v;
      if (host && v.includes('/') && !out.profileUrl && rec.profileUrl === v) out.profileUrl = v;
    }
  }
  // A bare handle in a LinkedIn column ("jane-doe-123").
  if (!out.linkedinHandle && clean(rec.linkedin) && /^[\w%-]+$/.test(clean(rec.linkedin))) {
    out.linkedinHandle = clean(rec.linkedin);
    out.linkedinUrl = `https://www.linkedin.com/in/${out.linkedinHandle}`;
  }

  // Company column holding a domain ("acme.io").
  if (out.company && DOMAIN_RE.test(out.company) && !/\s/.test(out.company)) {
    if (!out.domain) out.domain = out.company.toLowerCase().replace(/^www\./, '');
  }
  // Company email gives us the domain.
  if (out.email && !out.domain) {
    const d = out.email.split('@')[1];
    if (!isWebmail(d)) out.domain = d;
  }

  // Names.
  if (out.fullName && (!out.firstName || !out.lastName)) {
    const { firstName, lastName } = splitName(out.fullName);
    out.firstName ||= firstName;
    out.lastName ||= lastName;
  }
  if (!out.fullName && (out.firstName || out.lastName)) out.fullName = `${out.firstName} ${out.lastName}`.trim();

  return out;
}

/** Map a header row to canonical field names (null for unknown columns). */
export function mapHeaders(headers) {
  return headers.map((h) => HEADER_LOOKUP.get(normHeader(h)) ?? null);
}

function looksLikeHeader(cells) {
  const mapped = mapHeaders(cells).filter(Boolean).length;
  const hasData = cells.some((c) => classifyValue(c) !== 'text');
  return mapped >= 1 && !hasData && mapped >= Math.ceil(cells.length / 3);
}

/**
 * Parse one header-less line: "Jane Doe, VP Sales, Acme" / "Jane Doe - CTO at acme.com" /
 * "https://linkedin.com/in/janedoe" / "jane@acme.com".
 */
export function parseFreeCells(cells) {
  const splitSeps = (p) => (classifyValue(p) === 'text' ? p.split(/\s+[|–—-]\s+/) : [p]);
  const splitAt = (p, single) => {
    if (classifyValue(p) !== 'text') return [p];
    const m = p.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
    // "VP Sales at Acme" always; "Jane Doe at Acme" only when it's the whole line.
    return m && (single || TITLE_WORDS.test(m[1])) ? [m[1], m[2]] : [p];
  };
  const single = cells.filter((c) => clean(c)).length === 1;
  const parts = cells.map(clean).filter(Boolean)
    .flatMap(splitSeps)
    .flatMap((p, _, arr) => splitAt(p, single && arr.length <= 2))
    .map(clean)
    .filter((p) => p && !SUFFIXES.test(p) && !HONORIFICS.test(p));

  const rec = {};
  const texts = [];
  for (const p of parts) {
    const kind = classifyValue(p);
    if (kind === 'email') rec.email ??= p;
    else if (kind === 'linkedin') rec.linkedin ??= p;
    else if (kind === 'url') {
      const host = hostOf(p);
      if (host && !isNonCompanyHost(host)) rec.domain ??= p; else rec.profileUrl ??= p;
    } else texts.push(p);
  }

  // Assign remaining text: name, title (title-looking token), company.
  const remaining = [...texts];
  const titleIdx = remaining.findIndex((t) => TITLE_WORDS.test(t));
  if (titleIdx >= 0) rec.title = remaining.splice(titleIdx, 1)[0];
  const others = remaining.length;
  if (others === 1) {
    // One leftover word is far more likely a company than a person ("Hooli, CTO"); two+ words look like a name
    // unless we already have the org from a URL/email.
    const t = remaining[0];
    const hasOrg = rec.domain || (rec.email && !isWebmail(String(rec.email).split('@')[1]));
    if (!hasOrg && !/\s/.test(t) && rec.title) rec.company = t; else rec.fullName = t;
  } else if (others >= 2) {
    rec.fullName = remaining.shift();
    rec.company = remaining.shift();
    if (!rec.title && remaining.length) rec.title = remaining.shift();
  }
  return rec;
}

/**
 * Parse pasted text or CSV into normalized inputs.
 * Returns { inputs, columns } where columns describes how headers were mapped (null when header-less).
 */
export function parseInput(text) {
  const rows = parseCsv(String(text ?? ''));
  if (!rows.length) return { inputs: [], columns: null };

  if (looksLikeHeader(rows[0])) {
    const headers = rows[0];
    const fields = mapHeaders(headers);
    const inputs = rows.slice(1).map((cells) => {
      const rec = {};
      const raw = {};
      headers.forEach((h, i) => {
        raw[h] = cells[i] ?? '';
        const f = fields[i];
        if (f && cells[i] && !rec[f]) rec[f] = cells[i];
      });
      return normalizeRecord(rec, raw);
    });
    return { inputs, columns: headers.map((h, i) => ({ header: h, field: fields[i] })) };
  }

  const inputs = rows.map((cells) => normalizeRecord(parseFreeCells(cells), { line: cells.join(', ') }));
  return { inputs, columns: null };
}

/** What we can do with this input, and roughly what it costs. */
export function planFor(input, { verify = true, enrich = false } = {}) {
  const hasName = Boolean(input.firstName && input.lastName) || Boolean(input.fullName && input.fullName.includes(' '));
  const hasOrg = Boolean(input.domain || input.company);
  let strategy;
  let credits = 0;
  if (input.email) { strategy = 'verify-email'; }
  else if (hasName && hasOrg) { strategy = 'email-finder'; credits += 1; }
  else if (input.linkedinHandle) { strategy = 'linkedin-finder'; credits += 1; }
  else if (hasOrg && input.title) { strategy = 'title-at-company'; credits += 1; }
  else return { strategy: 'needs-input', credits: 0, reason: missingReason(input, hasName, hasOrg) };
  if (verify) credits += 0.5;
  if (enrich) credits += 1;
  return { strategy, credits };
}

function missingReason(input, hasName, hasOrg) {
  if (hasName && !hasOrg) return 'Add a company, domain or LinkedIn URL';
  if (!hasName && hasOrg) return 'Add a name, title or LinkedIn URL — or use Company search';
  if (input.firstName && !input.lastName) return 'Need a last name plus company';
  return 'Not enough to identify a person';
}
