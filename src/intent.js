// Turn a plain-English prospecting request into a structured search intent.
//
//   "senior leadership in technology, infra and ops at Stripe"
//   "25 heads of programs at aid and development agencies working with youth in Kenya"
//   "Jane Doe, VP Sales at Acme"
//
// Rule-based on purpose (no LLM key needed). Output shape is stable so a model-based parser can replace it.
import { hostOf, isNonCompanyHost, parseFreeCells, normalizeRecord } from './normalize.js';

// Hunter Domain Search departments.
const DEPARTMENT_TERMS = [
  ['it', ['technology', 'tech', 'engineering', 'engineers', 'it', 'infra', 'infrastructure', 'devops', 'platform', 'security', 'cybersecurity', 'software', 'cloud', 'data', 'developers', 'development team', 'cto', 'cio', 'ciso']],
  ['operations', ['ops', 'operations', 'operational', 'supply chain', 'logistics', 'procurement', 'coo']],
  ['finance', ['finance', 'financial', 'accounting', 'cfo', 'treasury']],
  ['sales', ['sales', 'revenue', 'business development', 'bd', 'partnerships', 'commercial', 'cro', 'account executives']],
  ['marketing', ['marketing', 'growth', 'brand', 'demand gen', 'cmo']],
  ['hr', ['hr', 'human resources', 'people team', 'talent', 'recruiting', 'recruitment', 'chro']],
  ['legal', ['legal', 'compliance', 'counsel', 'general counsel']],
  ['management', ['product', 'product management', 'cpo', 'strategy', 'programs', 'programmes', 'program', 'programme']],
  ['design', ['design', 'ux', 'creative']],
  ['communication', ['communications', 'comms', 'pr', 'public relations']],
  ['support', ['support', 'customer success', 'customer service']],
  ['education', ['education', 'learning', 'training']],
  ['health', ['health', 'medical', 'clinical']],
];

// Words that make a nice title keyword for ranking (more specific than the department).
const TITLE_KEYWORDS = new Set(['infra', 'infrastructure', 'devops', 'platform', 'security', 'data', 'cloud', 'product',
  'programs', 'programmes', 'program', 'programme', 'partnerships', 'growth', 'brand', 'talent', 'recruiting', 'design',
  'engineering', 'operations', 'sales', 'marketing', 'finance', 'legal', 'communications', 'technology', 'it', 'ops', 'ux']);

const CXO = { ceo: 'it', cto: 'it', cio: 'it', ciso: 'it', cfo: 'finance', coo: 'operations', cmo: 'marketing', cro: 'sales', cpo: 'management', chro: 'hr' };

const EXEC_TERMS = ['c-level', 'c-suite', 'c suite', 'cxo', 'cxos', 'chief', 'chiefs', 'founder', 'founders', 'co-founder', 'cofounders',
  'co-founders', 'president', 'presidents', 'vp', 'vps', 'vice president', 'vice presidents', 'svp', 'evp', 'executive', 'executives',
  'leadership', 'senior leadership', 'leaders', 'decision makers', 'decision-makers', 'owner', 'owners', 'partner', 'partners',
  'managing director', 'managing directors', 'head', 'heads', 'head of', 'heads of', 'ceo', 'ceos', 'cto', 'ctos', 'cfo', 'cfos', 'coo', 'coos',
  'cio', 'cmo', 'cro', 'cpo', 'ciso', 'chro', 'board', 'directors', 'director'];
const SENIOR_TERMS = ['senior', 'seniors', 'director', 'directors', 'manager', 'managers', 'leads', 'lead', 'principal', 'heads', 'head', 'leadership', 'senior leadership'];
const JUNIOR_TERMS = ['junior', 'associate', 'associates', 'analyst', 'analysts', 'coordinator', 'coordinators', 'entry level', 'entry-level'];

const PEOPLE_NOUNS = /^(people|persons|contacts|leads|prospects|names|emails|folks|individuals|decision[- ]makers)$/i;
const ORG_NOUNS = /^(companies|company|agencies|agency|startups|start-ups|firms|firm|ngos|ngo|nonprofits|non-profits|charities|organizations|organisations|orgs|studios|businesses|banks|schools|universities|hospitals|brands|retailers|manufacturers|consultancies|vendors|providers|labs|funds|investors|vcs|foundations|institutions|cooperatives|co-ops|clinics|publishers|platforms|saas|scaleups|scale-ups|chains|groups|hotels|restaurants|stores|airlines|insurers|lenders|fintechs|healthtechs|edtechs|nonprofit|enterprises|corporations|corporates|marketplaces|apps|shops|wineries|breweries|farms|factories|practices|networks|associations|councils|ministries|departments|governments|municipalities|hubs|accelerators|incubators|builders|makers|suppliers|distributors|wholesalers|exporters|importers|operators|carriers|utilities|charity|ventures)$/i;

const FILLER = /\b(i want to|i'd like to|i would like to|i need to|we want to|help me|can you|please|find me|find|get me|give me|show me|show|search for|search|look for|looking for|talk to|reach out to|reach|contact|connect with|some|different|the|of that particular company|that particular|particular|people|persons|contacts|leads|prospects|folks|who are|who work|working|based|located)\b/gi;

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, dozen: 12 };

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termRe = (terms) => new RegExp(`(?<![\\w-])(${[...terms].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![\\w-])`, 'gi');

const EXEC_RE = termRe(EXEC_TERMS);
const SENIOR_RE = termRe(SENIOR_TERMS);
const JUNIOR_RE = termRe(JUNIOR_TERMS);
const DEPT_RES = DEPARTMENT_TERMS.map(([dept, terms]) => [dept, termRe(terms)]);

const uniq = (a) => [...new Set(a)];
const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** "more" / "25 more" / "give me 10 more" → { more: true, count } */
export function parseMore(text) {
  const m = String(text).trim().match(/^(?:(?:give|show|find|get)\s+(?:me\s+)?)?(\d+|[a-z]+)?\s*more\b.*$/i);
  if (!m) return null;
  const n = m[1] ? (Number(m[1]) || NUMBER_WORDS[m[1].toLowerCase()] || null) : null;
  return { more: true, count: n };
}

function looksLikePersonLine(text) {
  // Starts with 2–3 capitalised words that are not role vocabulary, then a comma / dash / "at".
  const m = text.match(/^\s*((?:[A-Z][a-zA-Z'’.-]+\s+){1,2}[A-Z][a-zA-Z'’-]+)\s*(?:,|\s-\s|\s–\s|\s+at\s+|\s+@\s+|\s+(?=[\w-]+\.[a-z]{2,}\b)|\s*$)/);
  if (!m) return false;
  const words = m[1].toLowerCase().split(/\s+/);
  return !words.some((w) => EXEC_RE.test(w) || SENIOR_RE.test(w) || ORG_NOUNS.test(w) || PEOPLE_NOUNS.test(w))
    && !(EXEC_RE.lastIndex = SENIOR_RE.lastIndex = 0);
}

/**
 * @returns {{
 *   kind: 'person'|'company'|'discover',
 *   raw: string,
 *   person?: object,                    // normalized input for the email finder (kind=person)
 *   company?: { domain?: string, name?: string },
 *   seniority: string[], departments: string[], titleKeywords: string[], titles: string[],
 *   location: string|null,
 *   discoverQuery?: string,            // what we send to Hunter Discover (kind=discover)
 *   peopleCount: number, companyCount: number|null, perCompany: number,
 * }}
 */
export function parseIntent(text, { defaultCount = 10 } = {}) {
  const raw = String(text ?? '').trim();
  const intent = {
    kind: 'discover', raw, seniority: [], departments: [], titleKeywords: [], titles: [],
    location: null, peopleCount: defaultCount, companyCount: null, perCompany: 3,
  };
  if (!raw) return intent;

  // 1) A specific person: "Jane Doe, VP Sales at Acme" / "Jane Doe acme.com" / a LinkedIn URL / an email.
  if (/linkedin\.com\/in\//i.test(raw) || /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(raw) || looksLikePersonLine(raw)) {
    const cells = raw.split(/\s*,\s*/).flatMap((c) => c.split(/\s+(?:(?:at|@)\s+)?(?=[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?$)/i));
    const person = normalizeRecord(parseFreeCells(cells));
    if (person.linkedinHandle || person.email || (person.fullName && (person.company || person.domain))) {
      return { ...intent, kind: 'person', person, peopleCount: 1 };
    }
  }

  let rest = ` ${raw.replace(/[“”]/g, '"')} `;

  // 2) Counts: "25 people", "15 product agencies", "ten companies", "25 marketing directors".
  const toks = rest.trim().split(/\s+/);
  const bare = (w) => w.toLowerCase().replace(/[^\w-]/g, '');
  for (let i = 0; i < toks.length; i++) {
    const w = bare(toks[i]);
    const n = /^\d{1,3}$/.test(w) ? Number(w) : NUMBER_WORDS[w];
    if (!n) continue;
    for (let j = i + 1; j < Math.min(toks.length, i + 7); j++) {
      const v = bare(toks[j]);
      if (/^(at|in|of|from|with|for|to|who|that|and)$/.test(v)) break;
      if (PEOPLE_NOUNS.test(v) || isRoleWord(v)) { intent.peopleCount = n; break; }
      if (ORG_NOUNS.test(v)) { intent.companyCount = n; break; }
    }
  }
  rest = rest.replace(/\b(\d{1,3}|ten|fifteen|twenty|twenty-five|fifty|dozen)\b/gi, ' ');
  if (intent.companyCount) {
    intent.perCompany = intent.peopleCount !== defaultCount ? Math.max(1, Math.ceil(intent.peopleCount / intent.companyCount)) : 2;
    if (intent.peopleCount === defaultCount) intent.peopleCount = intent.companyCount * intent.perCompany;
  }

  // 3) Explicit company: a domain, or "at/of/from <Proper Name>".
  const domainTok = rest.split(/[\s,;()]+/).find((t) => /\./.test(t) && hostOf(t) && !isNonCompanyHost(hostOf(t)) && /^[\w.-]+(\/\S*)?$/.test(t));
  if (domainTok) {
    intent.company = { domain: hostOf(domainTok) };
    rest = rest.replace(domainTok, ' ');
  } else {
    const m = rest.match(/\b(?:at|of|from|@|for)\s+((?:[A-Z][\w&'’.-]*)(?:\s+(?:[A-Z][\w&'’.-]*|&|and|of))*)/);
    if (m) {
      const name = m[1].replace(/\s+(?:and|of|&)$/i, '').trim();
      const words = name.toLowerCase().split(/\s+/);
      const isVocab = words.every((w) => EXEC_RE.test(w) || SENIOR_RE.test(w) || DEPT_RES.some(([, re]) => { re.lastIndex = 0; return re.test(w); }));
      EXEC_RE.lastIndex = 0; SENIOR_RE.lastIndex = 0;
      if (!isVocab && !ORG_NOUNS.test(words[words.length - 1])) {
        intent.company = { name };
        rest = rest.replace(m[0], ' ');
      }
    }
  }

  // 4) Location: "in/based in/across <Proper Place>" — kept for Discover, shown as a chip.
  const loc = rest.match(/\b(?:in|based in|located in|across|around|near)\s+((?:the\s+)?[A-Z][\w'’.-]*(?:[\s,]+(?:[A-Z][\w'’.-]*))*)/);
  if (loc) {
    const place = loc[1].replace(/^the\s+/i, '').replace(/,\s*$/, '').trim();
    const words = place.toLowerCase().split(/[\s,]+/);
    const vocab = words.every((w) => DEPT_RES.some(([, re]) => { re.lastIndex = 0; return re.test(w); }) || TITLE_KEYWORDS.has(w));
    if (!vocab) intent.location = place;
  }

  // 5) Split "who" (people words) from "which orgs" (the organisation phrase, e.g. "climate tech startups in Nairobi").
  const words = rest.trim().split(/\s+/).filter(Boolean);
  const orgAt = intent.company ? -1 : words.findIndex((w) => ORG_NOUNS.test(bare(w)));
  let roleText = rest;
  let orgPhrase = null;
  if (orgAt >= 0) {
    let st = orgAt;
    while (st > 0) {
      const prev = bare(words[st - 1]);
      if (!prev || /,$/.test(words[st - 1]) || /^(at|of|from|in|to|for|with|me|some|different|other|more|new|many|few|several|like|talk|reach|contact|find|get|show|give|want|the|a|an|all|any)$/.test(prev) || isRoleWord(prev)) break;
      st--;
    }
    roleText = ` ${words.slice(0, st).join(' ')} `;
    orgPhrase = words.slice(st).join(' ');
  }

  // 6) Roles (only from the people part).
  const lower = roleText.toLowerCase();
  const exec = lower.match(EXEC_RE) ?? [];
  const senior = lower.match(SENIOR_RE) ?? [];
  const junior = lower.match(JUNIOR_RE) ?? [];
  if (exec.length) intent.seniority.push('executive');
  if (senior.length || /senior leadership|leadership|heads?\b/.test(lower)) intent.seniority.push('senior');
  if (junior.length) intent.seniority.push('junior');
  for (const t of exec) {
    const k = t.replace(/s$/, '');
    if (CXO[k]) { intent.departments.push(CXO[k]); intent.titles.push(k.toUpperCase()); }
  }
  for (const [dept, re] of DEPT_RES) {
    re.lastIndex = 0;
    const hits = lower.match(re);
    if (hits) {
      intent.departments.push(dept);
      for (const h of hits) if (TITLE_KEYWORDS.has(h)) intent.titleKeywords.push(h);
    }
  }
  intent.seniority = uniq(intent.seniority);
  intent.departments = uniq(intent.departments);
  intent.titleKeywords = uniq(intent.titleKeywords);
  intent.titles = uniq(intent.titles);

  // 7) Which mode?
  if (intent.company) {
    intent.kind = 'company';
    intent.perCompany = intent.peopleCount;
    return intent;
  }

  let q = orgPhrase ?? rest
    .replace(/\b(heads?|vps?|directors?|managers?|chiefs?)\s+of\s+(\w+)(\s+and\s+\w+)?/gi, ' ')
    .replace(EXEC_RE, ' ').replace(SENIOR_RE, ' ').replace(JUNIOR_RE, ' ');
  q = q.replace(FILLER, ' ').replace(/\b(more|other|new)\b/g, ' ')
    .replace(/^\W*(at|in|from|with|for|and|of)\b/i, ' ')
    .replace(/\s*,\s*(,\s*)+/g, ', ')
    .replace(/\s+(and|in|at|of|with|for)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, '')
    .trim();
  intent.discoverQuery = q || raw;
  return intent;
}

function isRoleWord(w) {
  EXEC_RE.lastIndex = 0; SENIOR_RE.lastIndex = 0; JUNIOR_RE.lastIndex = 0;
  const r = EXEC_RE.test(w) || SENIOR_RE.test(w) || JUNIOR_RE.test(w);
  EXEC_RE.lastIndex = 0; SENIOR_RE.lastIndex = 0; JUNIOR_RE.lastIndex = 0;
  return r;
}

/** Human-readable chips for the UI. */
export function describeIntent(intent) {
  const chips = [];
  if (intent.kind === 'person') {
    const p = intent.person;
    chips.push({ key: 'person', label: 'Person', value: p.fullName || p.linkedinHandle || p.email });
    if (p.title) chips.push({ key: 'title', label: 'Title', value: p.title });
    if (p.company || p.domain) chips.push({ key: 'company', label: 'Company', value: p.company || p.domain });
    return chips;
  }
  if (intent.company) chips.push({ key: 'company', label: 'Company', value: intent.company.domain || intent.company.name });
  if (intent.kind === 'discover') chips.push({ key: 'discover', label: 'Companies like', value: intent.discoverQuery });
  if (intent.seniority.length) chips.push({ key: 'seniority', label: 'Seniority', value: intent.seniority.map(titleCase).join(', ') });
  if (intent.departments.length) chips.push({ key: 'departments', label: 'Teams', value: intent.departments.map((d) => DEPT_LABEL[d] ?? d).join(', ') });
  if (intent.titles.length || intent.titleKeywords.length) chips.push({ key: 'titles', label: 'Title keywords', value: [...intent.titles, ...intent.titleKeywords].join(', ') });
  if (intent.location) chips.push({ key: 'location', label: 'Location', value: intent.location });
  if (intent.companyCount) chips.push({ key: 'companyCount', label: 'Companies', value: String(intent.companyCount) });
  chips.push({ key: 'peopleCount', label: 'People', value: String(intent.peopleCount) });
  return chips;
}

export const DEPT_LABEL = {
  it: 'Technology', operations: 'Operations', finance: 'Finance', sales: 'Sales', marketing: 'Marketing', hr: 'People/HR',
  legal: 'Legal', management: 'Product/Mgmt', design: 'Design', communication: 'Comms', support: 'Support',
  education: 'Education', health: 'Health', executive: 'Executive',
};
