// Confidence: one 0–100 number for "is this the right, deliverable email for the right person?"

const ABBREV: Record<string, string> = {
  vp: "vice president", svp: "senior vice president", evp: "executive vice president", avp: "assistant vice president",
  ceo: "chief executive officer", cto: "chief technology officer", cfo: "chief financial officer",
  coo: "chief operating officer", cmo: "chief marketing officer", cro: "chief revenue officer",
  cio: "chief information officer", ciso: "chief information security officer", cpo: "chief product officer",
  gm: "general manager", md: "managing director", mgr: "manager", dir: "director", eng: "engineering",
  sr: "senior", jr: "junior", hr: "human resources", bd: "business development", biz: "business",
  dev: "development", ops: "operations", mktg: "marketing", pm: "product manager",
};
const STOP = new Set(["of", "and", "the", "a", "an", "&", "for", "at", "in", "to", "senior", "junior", "global", "head"]);

const stem = (t: string) => {
  let prev: string;
  do {
    prev = t;
    if (t.length > 4) t = t.replace(/(ing|er|s)$/, "");
  } while (t !== prev);
  return t;
};

export function titleTokens(title: unknown): string[] {
  return String(title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((t) => (ABBREV[t] ?? t).split(" "))
    .map(stem)
    .filter((t) => t && !STOP.has(t));
}

// Rank words count for little: "CTO" must not match "CFO" just because both are "chief … officer".
const GENERIC = new Set(["chief", "officer", "vice", "president", "director", "manager", "lead", "executive",
  "principal", "staff", "associate", "assistant", "general", "managing", "team", "group", "member"].map(stem));
const weight = (t: string) => (GENERIC.has(t) ? 0.3 : 1);

/** 0..1 overlap between two job titles. */
export function titleSimilarity(a: unknown, b: unknown): number {
  const ta = new Set(titleTokens(a));
  const tb = new Set(titleTokens(b));
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += weight(t);
  const wa = [...ta].reduce((s, t) => s + weight(t), 0);
  const wb = [...tb].reduce((s, t) => s + weight(t), 0);
  return Math.min(1, shared / Math.min(wa, wb));
}
export const TITLE_MATCH = 0.5;

const normCo = (s: unknown) => String(s ?? "").toLowerCase()
  .replace(/\b(inc|llc|ltd|limited|corp|corporation|co|company|gmbh|plc|sa|ag|bv|group|holdings|technologies|technology|labs)\b\.?/g, "")
  .replace(/[^a-z0-9]/g, "");

export function companyMatches(a: unknown, b: unknown): boolean | null {
  const x = normCo(a);
  const y = normCo(b);
  if (!x || !y) return null;
  return x === y || x.includes(y) || y.includes(x);
}

export type Verification = { status: string; score?: number | null; date?: string | null; fromFinder?: boolean } | null;

export function scoreLead({ emailScore = null, verification = null, provided = false, identityPenalty = 0 }: {
  emailScore?: number | null; verification?: Verification; provided?: boolean; identityPenalty?: number;
}): number {
  const base = emailScore ?? (provided ? 60 : null);
  if (base === null && !verification) return 0;
  const vs = verification?.score ?? null;
  let conf: number;
  switch (verification?.status) {
    case "valid": conf = Math.max(base ?? 0, vs ?? 90, 85); break;
    case "invalid": conf = 0; break;
    case "disposable": conf = 5; break;
    case "accept_all": conf = Math.min(Math.max(base ?? 0, vs ?? 0) || 50, 75); break;
    case "webmail": conf = Math.min(vs ?? base ?? 50, 70); break;
    case "unknown": conf = Math.round((base ?? 50) * 0.7); break;
    default: conf = base ?? 0;
  }
  return Math.max(0, Math.min(100, Math.round(conf - identityPenalty)));
}

export const band = (c: number) => (c >= 80 ? "high" : c >= 50 ? "medium" : c > 0 ? "low" : "none");

export function statusOf({ email, verification, error }: { email?: string | null; verification?: Verification; error?: string | null }): string {
  if (error) return "error";
  if (!email) return "not_found";
  switch (verification?.status) {
    case "valid": return "verified";
    case "invalid": case "disposable": return "invalid";
    case "accept_all": case "unknown": case "webmail": return "risky";
    default: return "unverified";
  }
}
