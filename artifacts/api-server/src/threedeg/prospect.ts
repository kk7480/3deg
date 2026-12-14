// Prospecting sessions: plain English → a stream of people with emails.
//   person   → Email Finder
//   company  → Domain Search at that company (seniority / department filters)
//   discover → Hunter Discover (free) finds matching companies → Domain Search at each
// Sessions are persisted, so "give me 25 more" resumes, never repeats a person, and first serves
// people that were already paid for but not yet shown.
import { and, eq, inArray } from "drizzle-orm";
import { db, prospectSearchesTable, prospectContactsTable, prospectListMembersTable, prospectListsTable } from "@workspace/db";
import { newId } from "../lib/ids";
import type { HunterClient, HunterData } from "./hunter";
import { parseIntent, describeIntent, DEPT_LABEL, type Intent } from "./intent";
import { leadFromSearchEmail, resolvePerson, type Lead } from "./leads";

type CompanyRef = {
  domain?: string | null;
  name?: string | null;
  organization?: string | null;
  emailsCount?: number | null;
  searched?: boolean;
  pattern?: string | null;
  acceptAll?: boolean | null;
};
type Reserved = { lead: Lead; company: PublicCompany };
type PublicCompany = { domain: string | null; organization: string; size: number | null; pattern: string | null; acceptAll: boolean | null };

interface Cursor {
  companies: CompanyRef[];
  companyIdx: number;
  discoverOffset: number;
  discoverTotal: number | null;
  reserve: Reserved[];
  exhausted: boolean;
  perCompanyOffset: Record<string, number>;
}

export interface Session {
  id: string;
  tenantId: string;
  query: string;
  intent: Intent;
  dealId: string | null;
  hunterFilters: Record<string, unknown> | null;
  leads: Lead[];
  creditsSpent: number;
  cursor: Cursor;
  seen: Set<string>;
  isNew: boolean;
}

export type SearchEvent =
  | { type: "intent"; searchId: string; intentKind: string; chips: ReturnType<typeof describeIntent>; hunterFilters: Record<string, unknown> | null }
  | { type: "filters"; hunterFilters: Record<string, unknown>; totalCompanies: number }
  | { type: "company"; company: PublicCompany & { status: "queued" | "searching" | "done" | "empty"; shown?: number } }
  | { type: "lead"; lead: Lead }
  | { type: "note"; text: string }
  | { type: "error"; error: string }
  | { type: "done"; searchId: string; produced: number; total: number; creditsSpent: number; reserve: number; hasMore: boolean; companiesSearched: number };

const publicCompany = (c: CompanyRef): PublicCompany => ({
  domain: c.domain ?? null,
  organization: c.organization || c.name || c.domain || "",
  size: c.emailsCount ?? null,
  pattern: c.pattern ?? null,
  acceptAll: c.acceptAll ?? null,
});

export function startSession(tenantId: string, query: string, dealId: string | null = null): Session {
  const intent = parseIntent(query);
  return {
    id: newId("srch"), tenantId, query, intent, dealId, hunterFilters: null, leads: [], creditsSpent: 0, isNew: true, seen: new Set(),
    cursor: {
      companies: intent.company ? [{ domain: intent.company.domain ?? null, name: intent.company.name ?? null }] : [],
      companyIdx: 0, discoverOffset: 0, discoverTotal: null, reserve: [], exhausted: false, perCompanyOffset: {},
    },
  };
}

export async function loadSession(tenantId: string, id: string): Promise<Session | null> {
  const [row] = await db.select().from(prospectSearchesTable)
    .where(and(eq(prospectSearchesTable.tenantId, tenantId), eq(prospectSearchesTable.id, id))).limit(1);
  if (!row) return null;
  const leads = row.leads as unknown as Lead[];
  return {
    id: row.id, tenantId, query: row.query, intent: row.intent as unknown as Intent, dealId: row.dealId,
    hunterFilters: row.hunterFilters ?? null, leads, creditsSpent: row.creditsSpent, isNew: false,
    cursor: row.cursor as unknown as Cursor, seen: new Set(leads.map((l) => l.email)),
  };
}

async function persist(s: Session) {
  const values = {
    query: s.query,
    intent: s.intent as unknown as Record<string, unknown>,
    chips: describeIntent(s.intent),
    hunterFilters: s.hunterFilters,
    leads: s.leads as unknown as Record<string, unknown>[],
    cursor: s.cursor as unknown as Record<string, unknown>,
    shown: s.leads.length,
    creditsSpent: s.creditsSpent,
    dealId: s.dealId,
  };
  if (s.isNew) {
    await db.insert(prospectSearchesTable).values({ id: s.id, tenantId: s.tenantId, ...values });
    s.isNew = false;
  } else {
    await db.update(prospectSearchesTable).set(values)
      .where(and(eq(prospectSearchesTable.tenantId, s.tenantId), eq(prospectSearchesTable.id, s.id)));
  }
}

/** Mark leads this tenant already has as contacts (and which lists they're on). */
export async function annotateKnown(tenantId: string, leads: Lead[]) {
  const emails = leads.map((l) => l.email.toLowerCase());
  if (!emails.length) return;
  const contacts = await db.select({ id: prospectContactsTable.id, email: prospectContactsTable.email, stage: prospectContactsTable.stage })
    .from(prospectContactsTable)
    .where(and(eq(prospectContactsTable.tenantId, tenantId), inArray(prospectContactsTable.email, emails)));
  if (!contacts.length) return;
  const memberships = await db.select({ contactId: prospectListMembersTable.contactId, name: prospectListsTable.name })
    .from(prospectListMembersTable)
    .innerJoin(prospectListsTable, and(eq(prospectListsTable.id, prospectListMembersTable.listId), eq(prospectListsTable.tenantId, tenantId)))
    .where(and(eq(prospectListMembersTable.tenantId, tenantId), inArray(prospectListMembersTable.contactId, contacts.map((c) => c.id))));
  const byEmail = new Map(contacts.map((c) => [c.email, c]));
  for (const l of leads) {
    const c = byEmail.get(l.email.toLowerCase());
    if (!c) continue;
    l.contactId = c.id;
    l.stage = c.stage;
    l.inLists = memberships.filter((m) => m.contactId === c.id).map((m) => m.name);
  }
}

export async function runSession(
  s: Session,
  count: number,
  hunter: HunterClient,
  emit: (e: SearchEvent) => void,
  { maxCredits = Number(process.env.MAX_CREDITS_PER_SEARCH ?? 30) } = {},
): Promise<void> {
  const { intent, cursor } = s;
  const before = hunter.stats.credits;
  let produced = 0;
  const budgetLeft = () => maxCredits - (hunter.stats.credits - before);

  const pushAll = async (items: Reserved[]) => {
    const fresh = items.filter((i) => !s.seen.has(i.lead.email));
    await annotateKnown(s.tenantId, fresh.map((i) => i.lead));
    for (const { lead, company } of fresh) {
      if (s.seen.has(lead.email)) continue;
      s.seen.add(lead.email);
      lead.searchId = s.id;
      lead.companyInfo = company ? { domain: company.domain, organization: company.organization, size: company.size } : null;
      s.leads.push(lead);
      produced++;
      emit({ type: "lead", lead });
    }
  };

  emit({ type: "intent", searchId: s.id, intentKind: intent.kind, chips: describeIntent(intent), hunterFilters: s.hunterFilters });

  // 0) People already paid for come first (free).
  if (cursor.reserve.length && intent.kind !== "person") {
    cursor.reserve.sort((a, b) => b.lead.relevance - a.lead.relevance || b.lead.confidence - a.lead.confidence);
    const take = cursor.reserve.splice(0, count);
    await pushAll(take);
    if (produced) emit({ type: "note", text: `${produced} from companies already searched (no extra credits)` });
  }

  try {
    if (intent.kind === "person") {
      if (!cursor.exhausted && intent.person) {
        cursor.exhausted = true;
        const { lead, note } = await resolvePerson(intent.person, hunter);
        if (lead) await pushAll([{ lead, company: publicCompany({ domain: lead.domain, organization: lead.company }) }]);
        else emit({ type: "note", text: note ?? "No email found for this person" });
      }
    } else {
      const perCompany = intent.kind === "company" ? count : intent.perCompany || 3;
      let attempts = 0;
      while (produced < count && !cursor.exhausted && attempts < 60) {
        attempts++;
        if (budgetLeft() < 1) { emit({ type: "note", text: `Stopped at the ${maxCredits}-credit limit for one search. Ask for more to continue.` }); break; }
        if (cursor.companyIdx >= cursor.companies.length) {
          if (intent.kind === "company" || !(await discoverMore(s, hunter, emit))) { cursor.exhausted = true; break; }
        }
        const company = cursor.companies[cursor.companyIdx]!;
        const got = await searchCompany(s, company, hunter, emit);
        if (!got) { cursor.companyIdx++; continue; }
        const fresh = got.items.filter((g) => !s.seen.has(g.lead.email))
          .sort((a, b) => b.lead.relevance - a.lead.relevance || b.lead.confidence - a.lead.confidence);
        const take = fresh.slice(0, Math.min(perCompany, count - produced));
        const rest = fresh.slice(take.length).filter((g) => !cursor.reserve.some((r) => r.lead.email === g.lead.email));
        const beforeN = produced;
        await pushAll(take);
        cursor.reserve.push(...rest);
        emit({ type: "company", company: { ...publicCompany(company), status: "done", shown: produced - beforeN } });
        if (intent.kind === "company") {
          if (got.more) continue;
          cursor.exhausted = true;
        }
        cursor.companyIdx++;
      }
    }
  } catch (err) {
    emit({ type: "error", error: (err as Error).message });
  }

  const spent = hunter.stats.credits - before;
  s.creditsSpent += spent;
  await persist(s);
  emit({
    type: "done", searchId: s.id, produced, total: s.leads.length, creditsSpent: spent, reserve: cursor.reserve.length,
    hasMore: !cursor.exhausted || cursor.reserve.length > 0, companiesSearched: cursor.companies.filter((c) => c.searched).length,
  });
}

async function discoverMore(s: Session, hunter: HunterClient, emit: (e: SearchEvent) => void): Promise<boolean> {
  const { intent, cursor } = s;
  if (cursor.discoverTotal !== null && cursor.discoverOffset >= cursor.discoverTotal) return false;
  const limit = 25;
  const r = await hunter.discover({ query: intent.discoverQuery, limit, offset: cursor.discoverOffset });
  const list: HunterData[] = r.data ?? [];
  cursor.discoverTotal = r.meta?.results ?? list.length;
  cursor.discoverOffset += limit;
  if (r.meta?.filters && !s.hunterFilters) {
    s.hunterFilters = r.meta.filters;
    emit({ type: "filters", hunterFilters: r.meta.filters, totalCompanies: cursor.discoverTotal ?? 0 });
  }
  let fresh = list.filter((c) => (c.emails_count?.personal ?? 1) > 0 && !cursor.companies.some((x) => x.domain === c.domain));
  if (intent.companyCount) fresh = fresh.slice(0, Math.max(0, intent.companyCount * 3 - cursor.companies.length));
  for (const c of fresh) {
    const ref: CompanyRef = { domain: c.domain, organization: c.organization, emailsCount: c.emails_count?.total ?? null, searched: false };
    cursor.companies.push(ref);
    emit({ type: "company", company: { ...publicCompany(ref), status: "queued" } });
  }
  return fresh.length > 0;
}

async function searchCompany(s: Session, company: CompanyRef, hunter: HunterClient, emit: (e: SearchEvent) => void) {
  const { intent, cursor } = s;
  emit({ type: "company", company: { ...publicCompany(company), status: "searching" } });
  const key = company.domain || company.name || "";
  const offset = cursor.perCompanyOffset[key] ?? 0;
  const params: Record<string, unknown> = {
    ...(company.domain ? { domain: company.domain } : { company: company.name }),
    type: "personal", limit: 10, offset,
    seniority: intent.seniority.join(",") || undefined,
    department: intent.departments.join(",") || undefined,
  };
  let r = await hunter.domainSearch(params);
  let relaxed = false;
  // Nobody in the requested teams: fall back to the seniority alone (no credit is spent on empty results).
  if (!r.data?.emails?.length && params.department && params.seniority && offset === 0) {
    r = await hunter.domainSearch({ ...params, department: undefined });
    if (r.data?.emails?.length) {
      relaxed = true;
      const teams = intent.departments.map((d) => DEPT_LABEL[d] ?? d).join(" / ");
      emit({ type: "note", text: `${r.data.organization || key}: no one listed in ${teams}, so showing other ${intent.seniority.join("/")} people (marked “Broader match”)` });
    }
  }
  company.searched = true;
  const d: HunterData = r.data ?? {};
  company.domain ||= d.domain;
  company.organization ||= d.organization;
  company.pattern = d.pattern ?? null;
  company.acceptAll = d.accept_all ?? null;
  const emails: HunterData[] = d.emails ?? [];
  cursor.perCompanyOffset[key] = offset + emails.length;
  if (!emails.length) {
    emit({ type: "company", company: { ...publicCompany(company), status: "empty" } });
    return null;
  }
  const total = r.meta?.results ?? emails.length;
  const items: Reserved[] = emails.filter((e) => e.value).map((e) => {
    const lead = leadFromSearchEmail(e, d, intent, { domain: company.domain, organization: company.organization });
    if (relaxed) { lead.broaderMatch = true; lead.relevance = Math.max(0, lead.relevance - 0.5); }
    return { lead, company: publicCompany(company) };
  });
  return { items, more: offset + emails.length < total };
}
