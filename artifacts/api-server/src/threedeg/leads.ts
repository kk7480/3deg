// Lead = one person with an email, as returned by a search. Builders shared by search modes.
import type { HunterClient, HunterData } from "./hunter";
import type { Intent } from "./intent";
import { planFor, type PersonInput } from "./normalize";
import { scoreLead, band, statusOf, titleSimilarity, companyMatches, TITLE_MATCH, type Verification } from "./score";

export interface Lead {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  title: string | null;
  seniority: string | null;
  department: string | null;
  company: string | null;
  domain: string | null;
  linkedinUrl: string | null;
  phone: string | null;
  location?: string | null;
  emailScore: number | null;
  verification: Verification;
  acceptAll: boolean;
  confidence: number;
  band: string;
  status: string;
  relevance: number;
  broaderMatch?: boolean;
  why: string[];
  sources: { domain?: string; uri?: string; lastSeen?: string | null }[];
  contactId?: string | null;
  inLists?: string[];
  stage?: string | null;
  searchId?: string | null;
  companyInfo?: { domain?: string | null; organization?: string | null; size?: number | null } | null;
}

const SENIORITY_RANK: Record<string, number> = { executive: 3, senior: 2, junior: 1 };

/** How well this person fits the request (ordering only, not part of confidence). */
export function relevance(e: HunterData, intent: Intent): number {
  let r = 0;
  const wanted = [...intent.titles, ...intent.titleKeywords];
  if (wanted.length && e.position) r += Math.max(...wanted.map((t) => titleSimilarity(t, e.position))) * 0.6;
  if (intent.seniority.length && e.seniority) r += intent.seniority.includes(e.seniority) ? 0.25 : 0;
  else r += ((SENIORITY_RANK[e.seniority] ?? 0) / 3) * 0.15;
  if (intent.departments.length && e.department && intent.departments.includes(e.department)) r += 0.15;
  return Math.min(1, r);
}

/** Human-readable reasons behind the score. */
export function explain(e: HunterData, verification: Verification, acceptAll: boolean): string[] {
  const why: string[] = [];
  const sources: HunterData[] = Array.isArray(e.sources) ? e.sources.filter(Boolean) : [];
  const n = sources.length || e.sourceCount || 0;
  if (n) {
    const latest = [...sources].sort((a, b) => String(b.last_seen_on).localeCompare(String(a.last_seen_on)))[0];
    why.push(`Found on ${n} public source${n === 1 ? "" : "s"}${latest?.domain ? ` (e.g. ${latest.domain}${latest.last_seen_on ? `, seen ${latest.last_seen_on}` : ""})` : ""}`);
  } else if (e.source_type === "pattern" || e.provenance === "pattern") {
    why.push("Built from the company’s email pattern (not seen published)");
  }
  if (e.confidence != null || e.score != null) why.push(`Hunter confidence ${e.confidence ?? e.score}`);
  const vs = verification?.status;
  if (vs === "valid") why.push(`Mailbox verified${verification?.date ? ` on ${verification.date}` : ""}`);
  else if (vs === "accept_all" || acceptAll) why.push("Catch-all domain: mailbox can’t be confirmed");
  else if (vs === "invalid") why.push("Verifier says this mailbox does not exist");
  else if (vs) why.push(`Verifier: ${vs}`);
  else why.push("Not verified yet");
  return why;
}

export function leadFromSearchEmail(e: HunterData, org: HunterData, intent: Intent, company: { domain?: string | null; organization?: string | null }): Lead {
  const verification: Verification = e.verification?.status ? { status: e.verification.status, date: e.verification.date ?? null, fromFinder: true } : null;
  const confidence = scoreLead({ emailScore: e.confidence ?? null, verification });
  return {
    id: e.value,
    email: e.value,
    firstName: e.first_name ?? null,
    lastName: e.last_name ?? null,
    fullName: [e.first_name, e.last_name].filter(Boolean).join(" ") || null,
    title: e.position ?? null,
    seniority: e.seniority ?? null,
    department: e.department ?? null,
    company: org.organization || company.organization || null,
    domain: org.domain || company.domain || null,
    linkedinUrl: e.linkedin ?? null,
    phone: e.phone_number ?? null,
    emailScore: e.confidence ?? null,
    verification,
    acceptAll: Boolean(org.accept_all),
    confidence,
    band: band(confidence),
    status: statusOf({ email: e.value, verification }),
    relevance: relevance(e, intent),
    why: explain(e, verification, Boolean(org.accept_all)),
    sources: (e.sources ?? []).slice(0, 5).map((s: HunterData) => ({ domain: s.domain, uri: s.uri, lastSeen: s.last_seen_on ?? null })),
  };
}

/** Resolve one described person ("Jane Doe, VP Sales at Acme" / LinkedIn URL / email) into a lead. */
export async function resolvePerson(input: PersonInput, hunter: HunterClient): Promise<{ lead: Lead | null; note?: string }> {
  const plan = planFor(input);
  if (plan.strategy === "needs-input") return { lead: null, note: plan.reason };

  let d: HunterData = null;
  let email = input.email;
  if (plan.strategy === "email-finder" || plan.strategy === "linkedin-finder") {
    const params: Record<string, unknown> = {};
    if (plan.strategy === "email-finder") {
      if (input.domain) params.domain = input.domain; else params.company = input.company;
      if (input.firstName && input.lastName) { params.first_name = input.firstName; params.last_name = input.lastName; }
      else params.full_name = input.fullName;
    } else params.linkedin_handle = input.linkedinHandle;
    let r = await hunter.emailFinder(params);
    if (!r.data?.email && plan.strategy === "email-finder" && input.linkedinHandle) r = await hunter.emailFinder({ linkedin_handle: input.linkedinHandle });
    if (r.status === 451) return { lead: null, note: "This person asked Hunter not to process their data" };
    if (!r.data?.email) return { lead: null, note: "No email found for this person" };
    d = r.data;
    email = d.email;
  } else if (plan.strategy === "title-at-company") {
    const r = await hunter.domainSearch({ ...(input.domain ? { domain: input.domain } : { company: input.company }), type: "personal", limit: 10 });
    const emails: HunterData[] = r.data?.emails ?? [];
    let best: { e: HunterData; sim: number } | null = null;
    for (const e of emails) {
      const sim = titleSimilarity(input.title, e.position);
      if (sim >= TITLE_MATCH && (!best || sim > best.sim)) best = { e, sim };
    }
    if (!best) return { lead: null, note: `No one matching “${input.title}” found at ${r.data?.organization || input.company || input.domain}` };
    d = { ...best.e, email: best.e.value, score: best.e.confidence, company: r.data?.organization, domain: r.data?.domain, accept_all: r.data?.accept_all };
    email = best.e.value;
  }

  // Verify unless Hunter verified it recently.
  let verification: Verification = null;
  const fv = d?.verification;
  const recent = fv?.status === "valid" && fv.date && (Date.now() - new Date(fv.date).getTime()) / 86400000 <= 90;
  if (recent) verification = { status: "valid", date: fv.date, fromFinder: true };
  else {
    const v = await hunter.emailVerifier(email);
    if (v.data) verification = { status: v.data.status, score: v.data.score ?? null };
  }

  let penalty = plan.strategy === "title-at-company" ? 15 : 0;
  const notes: string[] = [];
  const position = d?.position ?? null;
  if (input.title && position && plan.strategy !== "title-at-company" && titleSimilarity(input.title, position) < TITLE_MATCH) {
    penalty += 10;
    notes.push(`Title differs — you had “${input.title}”, Hunter has “${position}”`);
  }
  if (input.company && d?.company && companyMatches(input.company, d.company) === false) {
    penalty += 15;
    notes.push(`Company differs — you had “${input.company}”, Hunter has “${d.company}”`);
  }
  const emailScore = d?.score ?? null;
  const confidence = scoreLead({ emailScore, verification, provided: plan.strategy === "verify-email", identityPenalty: penalty });
  const acceptAll = Boolean(d?.accept_all) || verification?.status === "accept_all";
  const firstName = d?.first_name || input.firstName || null;
  const lastName = d?.last_name || input.lastName || null;
  return {
    lead: {
      id: email, email,
      firstName, lastName, fullName: [firstName, lastName].filter(Boolean).join(" ") || input.fullName || null,
      title: position || input.title || null, seniority: d?.seniority ?? null, department: d?.department ?? null,
      company: d?.company || input.company || null, domain: d?.domain || input.domain || email.split("@")[1] || null,
      linkedinUrl: d?.linkedin_url || d?.linkedin || input.linkedinUrl || null, phone: d?.phone_number ?? null,
      emailScore, verification, acceptAll, confidence, band: band(confidence),
      status: statusOf({ email, verification }), relevance: 1,
      why: [...explain({ ...d, sourceCount: d?.sources?.length ?? 0 }, verification, acceptAll), ...notes],
      sources: (d?.sources ?? []).slice(0, 5).map((s: HunterData) => ({ domain: s.domain, uri: s.uri, lastSeen: s.last_seen_on ?? null })),
    },
  };
}
