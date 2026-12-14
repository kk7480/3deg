// Turn messy, partial person descriptions into structured lookup inputs.

const NON_COMPANY_HOSTS = new Set([
  "linkedin.com", "twitter.com", "x.com", "facebook.com", "instagram.com", "github.com", "medium.com",
  "crunchbase.com", "angel.co", "wellfound.com", "youtube.com", "tiktok.com", "substack.com",
  "google.com", "bit.ly", "linktr.ee", "about.me", "zoominfo.com", "apollo.io", "rocketreach.co",
]);

const WEBMAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "msn.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.de",
  "yandex.com", "mail.com", "zoho.com", "qq.com", "163.com", "fastmail.com", "hey.com",
]);

const EMAIL_RE = /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i;
const DOMAIN_RE = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const LINKEDIN_RE = /linkedin\.com\/(?:mwlite\/)?in\/([^/?#\s]+)/i;
export const TITLE_WORDS = /\b(ceo|cto|cfo|coo|cmo|cro|cio|ciso|cpo|vp|svp|evp|avp|chief|president|founder|co-?founder|owner|partner|director|head|manager|lead|engineer|developer|architect|officer|principal|analyst|consultant|specialist|executive|associate|counsel|recruiter|designer|scientist|sales|marketing|product|operations|hr|people|talent|growth|account|business development|bdr|sdr|ae|gm|general manager|chairman|board|advisor|investor|editor|producer|attorney|professor)\b/i;
const HONORIFICS = /^(mr|mrs|ms|miss|dr|prof|sir|madam|mx)\.?$/i;
const SUFFIXES = /^(jr|sr|ii|iii|iv|phd|ph\.d|md|mba|cpa|esq|pmp|cfa|pe)\.?$/i;

export interface PersonInput {
  fullName: string;
  firstName: string;
  lastName: string;
  title: string;
  company: string;
  domain: string;
  email: string;
  linkedinHandle: string;
  linkedinUrl: string;
  profileUrl: string;
}

export type RawPerson = Partial<Record<"fullName" | "firstName" | "lastName" | "title" | "company" | "domain" | "linkedin" | "email" | "profileUrl", string>>;

export function hostOf(value: unknown): string | null {
  if (!value) return null;
  let v = String(value).trim();
  if (!/^[a-z]+:\/\//i.test(v)) v = `https://${v}`;
  try {
    const host = new URL(v).hostname.toLowerCase().replace(/^www\d?\./, "");
    return DOMAIN_RE.test(host) ? host : null;
  } catch {
    return null;
  }
}

const baseHost = (host: string) => host.split(".").slice(-2).join(".");
export const isNonCompanyHost = (host: string) => NON_COMPANY_HOSTS.has(host) || NON_COMPANY_HOSTS.has(baseHost(host));
export const isWebmail = (domain: string) => WEBMAIL.has(String(domain).toLowerCase());

export function linkedinHandleOf(value: unknown): string | null {
  if (!value) return null;
  const m = String(value).match(LINKEDIN_RE);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!).replace(/\/$/, "");
  } catch {
    return m[1]!;
  }
}

export function splitName(full: string): { firstName: string; lastName: string } {
  if (!full) return { firstName: "", lastName: "" };
  let s = String(full).replace(/\([^)]*\)/g, " ").replace(/"[^"]*"/g, " ");
  const [main, ...rest] = s.split(",");
  if (rest.length && rest.every((r) => SUFFIXES.test(r.trim()) || r.trim() === "")) s = main!;
  const parts = s.split(/\s+/).filter(Boolean).filter((p) => !HONORIFICS.test(p) && !SUFFIXES.test(p.replace(/,$/, "")));
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: "" };
  return { firstName: parts[0]!, lastName: parts[parts.length - 1]! };
}

const clean = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());

function classifyValue(v: string): "email" | "linkedin" | "url" | "text" {
  if (EMAIL_RE.test(v)) return "email";
  if (LINKEDIN_RE.test(v)) return "linkedin";
  if (/^https?:\/\//i.test(v) || /^www\./i.test(v)) return "url";
  if (DOMAIN_RE.test(v) && !/\s/.test(v)) return "url";
  return "text";
}

export function normalizeRecord(rec: RawPerson): PersonInput {
  const out: PersonInput = {
    fullName: clean(rec.fullName), firstName: clean(rec.firstName), lastName: clean(rec.lastName),
    title: clean(rec.title), company: clean(rec.company),
    domain: "", email: "", linkedinHandle: "", linkedinUrl: "", profileUrl: "",
  };
  for (const v of [rec.domain, rec.linkedin, rec.profileUrl, rec.email].map(clean).filter(Boolean)) {
    const kind = classifyValue(v);
    if (kind === "email" && !out.email) out.email = v.toLowerCase();
    else if (kind === "linkedin" && !out.linkedinHandle) {
      out.linkedinHandle = linkedinHandleOf(v) ?? "";
      out.linkedinUrl = `https://www.linkedin.com/in/${out.linkedinHandle}`;
    } else if (kind === "url") {
      const host = hostOf(v);
      if (host && !isNonCompanyHost(host)) { if (!out.domain) out.domain = host; }
      else if (!out.profileUrl) out.profileUrl = v;
    }
  }
  if (!out.linkedinHandle && clean(rec.linkedin) && /^[\w%-]+$/.test(clean(rec.linkedin))) {
    out.linkedinHandle = clean(rec.linkedin);
    out.linkedinUrl = `https://www.linkedin.com/in/${out.linkedinHandle}`;
  }
  if (out.company && DOMAIN_RE.test(out.company) && !/\s/.test(out.company) && !out.domain) {
    out.domain = out.company.toLowerCase().replace(/^www\./, "");
  }
  if (out.email && !out.domain) {
    const d = out.email.split("@")[1]!;
    if (!isWebmail(d)) out.domain = d;
  }
  if (out.fullName && (!out.firstName || !out.lastName)) {
    const { firstName, lastName } = splitName(out.fullName);
    out.firstName ||= firstName;
    out.lastName ||= lastName;
  }
  if (!out.fullName && (out.firstName || out.lastName)) out.fullName = `${out.firstName} ${out.lastName}`.trim();
  return out;
}

/** Parse one header-less line: "Jane Doe, VP Sales, Acme" / "Jane Doe - CTO at acme.com" / a LinkedIn URL / an email. */
export function parseFreeCells(cells: string[]): RawPerson {
  const splitSeps = (p: string) => (classifyValue(p) === "text" ? p.split(/\s+[|–—-]\s+/) : [p]);
  const splitAt = (p: string, single: boolean) => {
    if (classifyValue(p) !== "text") return [p];
    const m = p.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
    return m && (single || TITLE_WORDS.test(m[1]!)) ? [m[1]!, m[2]!] : [p];
  };
  const single = cells.filter((c) => clean(c)).length === 1;
  const parts = cells.map(clean).filter(Boolean)
    .flatMap(splitSeps)
    .flatMap((p, _i, arr) => splitAt(p, single && arr.length <= 2))
    .map(clean)
    .filter((p) => p && !SUFFIXES.test(p) && !HONORIFICS.test(p));

  const rec: RawPerson = {};
  const texts: string[] = [];
  for (const p of parts) {
    const kind = classifyValue(p);
    if (kind === "email") rec.email ??= p;
    else if (kind === "linkedin") rec.linkedin ??= p;
    else if (kind === "url") {
      const host = hostOf(p);
      if (host && !isNonCompanyHost(host)) rec.domain ??= p;
      else rec.profileUrl ??= p;
    } else texts.push(p);
  }
  const remaining = [...texts];
  const titleIdx = remaining.findIndex((t) => TITLE_WORDS.test(t));
  if (titleIdx >= 0) rec.title = remaining.splice(titleIdx, 1)[0];
  if (remaining.length === 1) {
    const t = remaining[0]!;
    const hasOrg = rec.domain || (rec.email && !isWebmail(String(rec.email).split("@")[1]));
    if (!hasOrg && !/\s/.test(t) && rec.title) rec.company = t;
    else rec.fullName = t;
  } else if (remaining.length >= 2) {
    rec.fullName = remaining.shift();
    rec.company = remaining.shift();
    if (!rec.title && remaining.length) rec.title = remaining.shift();
  }
  return rec;
}

export type Strategy = "verify-email" | "email-finder" | "linkedin-finder" | "title-at-company" | "needs-input";

export function planFor(input: PersonInput): { strategy: Strategy; reason?: string } {
  const hasName = Boolean(input.firstName && input.lastName) || Boolean(input.fullName && input.fullName.includes(" "));
  const hasOrg = Boolean(input.domain || input.company);
  if (input.email) return { strategy: "verify-email" };
  if (hasName && hasOrg) return { strategy: "email-finder" };
  if (input.linkedinHandle) return { strategy: "linkedin-finder" };
  if (hasOrg && input.title) return { strategy: "title-at-company" };
  if (hasName && !hasOrg) return { strategy: "needs-input", reason: "Add a company, domain or LinkedIn URL" };
  return { strategy: "needs-input", reason: "Not enough to identify a person — add a full name and company" };
}
