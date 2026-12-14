// Confidence scoring: one 0–100 number combining "is this the right email" and "is this the right person".

const ABBREV = {
  vp: 'vice president', svp: 'senior vice president', evp: 'executive vice president', avp: 'assistant vice president',
  ceo: 'chief executive officer', cto: 'chief technology officer', cfo: 'chief financial officer',
  coo: 'chief operating officer', cmo: 'chief marketing officer', cro: 'chief revenue officer',
  cio: 'chief information officer', ciso: 'chief information security officer', cpo: 'chief product officer',
  gm: 'general manager', md: 'managing director', mgr: 'manager', dir: 'director', eng: 'engineering',
  sr: 'senior', jr: 'junior', hr: 'human resources', bd: 'business development', biz: 'business',
  dev: 'development', ops: 'operations', mktg: 'marketing', pm: 'product manager',
};
const STOP = new Set(['of', 'and', 'the', 'a', 'an', '&', 'for', 'at', 'in', 'to', 'senior', 'junior', 'global', 'head']);

const stem = (t) => {
  let prev;
  do { prev = t; if (t.length > 4) t = t.replace(/(ing|er|s)$/, ''); } while (t !== prev);
  return t;
};

export function titleTokens(title) {
  return String(title ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((t) => (ABBREV[t] ?? t).split(' '))
    .map(stem)
    .filter((t) => t && !STOP.has(t));
}

// Rank / seniority words: shared ones count for little ("CTO" vs "CFO" must not match).
const GENERIC = new Set(['chief', 'officer', 'vice', 'president', 'director', 'manager', 'lead', 'executive',
  'principal', 'staff', 'associate', 'assistant', 'general', 'managing', 'team', 'group', 'member'].map(stem));
const weight = (t) => (GENERIC.has(t) ? 0.3 : 1);

/** 0..1 overlap between two job titles (specific words weigh more than rank words). */
export function titleSimilarity(a, b) {
  const ta = new Set(titleTokens(a));
  const tb = new Set(titleTokens(b));
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += weight(t);
  const wa = [...ta].reduce((s, t) => s + weight(t), 0);
  const wb = [...tb].reduce((s, t) => s + weight(t), 0);
  return Math.min(1, shared / Math.min(wa, wb));
}

/** Titles similar enough to be the same role. */
export const TITLE_MATCH = 0.5;

const normCo = (s) => String(s ?? '').toLowerCase()
  .replace(/\b(inc|llc|ltd|limited|corp|corporation|co|company|gmbh|plc|sa|ag|bv|group|holdings|technologies|technology|labs)\b\.?/g, '')
  .replace(/[^a-z0-9]/g, '');

export function companyMatches(a, b) {
  const x = normCo(a);
  const y = normCo(b);
  if (!x || !y) return null;
  return x === y || x.includes(y) || y.includes(x);
}

/**
 * @param {object} p
 * @param {number|null} p.emailScore     Hunter finder score / domain-search confidence (0–100)
 * @param {object|null} p.verification   { status, score } from the verifier (or finder's embedded verification)
 * @param {boolean} p.provided           email came from the input list
 * @param {number} p.identityPenalty     points deducted for identity doubts (title/company mismatch, title-only match)
 */
export function scoreLead({ emailScore = null, verification = null, provided = false, identityPenalty = 0 }) {
  let base = emailScore ?? (provided ? 60 : null);
  if (base === null && !verification) return 0;

  let conf;
  const vs = verification?.score ?? null;
  switch (verification?.status) {
    case 'valid': conf = Math.max(base ?? 0, vs ?? 90, 85); break;
    case 'invalid': conf = 0; break;
    case 'disposable': conf = 5; break;
    case 'accept_all': conf = Math.min(Math.max(base ?? 0, vs ?? 0) || 50, 75); break; // catch-all: can't be confirmed
    case 'webmail': conf = Math.min(vs ?? base ?? 50, 70); break;
    case 'unknown': conf = Math.round((base ?? 50) * 0.7); break;
    default: conf = base ?? 0;
  }
  return Math.max(0, Math.min(100, Math.round(conf - identityPenalty)));
}

export function band(confidence) {
  if (confidence >= 80) return 'high';
  if (confidence >= 50) return 'medium';
  if (confidence > 0) return 'low';
  return 'none';
}

/** Human-facing status from what we know about the email. */
export function statusOf({ email, verification, error }) {
  if (error) return 'error';
  if (!email) return 'not_found';
  switch (verification?.status) {
    case 'valid': return 'verified';
    case 'invalid': case 'disposable': return 'invalid';
    case 'accept_all': case 'unknown': case 'webmail': return 'risky';
    default: return 'unverified';
  }
}
