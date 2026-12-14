// Fault-Line Map (Seismic Tool Kit #1): our executives matched to the prospect's decision-makers.
// "Their team" is filled from 3 Degrees contacts; a line's strength comes from real outreach signals.
import { and, eq, inArray } from "drizzle-orm";
import { db, dealsTable, ownersTable, dealFaultLinesTable as linesT, prospectContactsTable as contactsT } from "@workspace/db";
import { HttpError, upsertContacts, contactRelations, serializeContact } from "./crm";
import type { Lead } from "./leads";

export const FAULT_LINES = [
  { line: "executive", ourLabel: "CEO", theirLabel: "CEO / Board", query: (a: string) => `CEO and board leadership at ${a}` },
  { line: "financial", ourLabel: "CFO / Legal GC", theirLabel: "CFO / Procurement", query: (a: string) => `CFO, finance and procurement leadership at ${a}` },
  { line: "technical", ourLabel: "VP Engineering", theirLabel: "CTO / InfoSec", query: (a: string) => `CTO, CISO and security leadership at ${a}` },
  { line: "champion", ourLabel: "Account Exec", theirLabel: "Executive Champion", query: (a: string) => `VP and director leadership at ${a}` },
] as const;
export type FaultLineKind = (typeof FAULT_LINES)[number]["line"];

const STRONG = new Set(["replied", "interested", "meeting"]);
const ACTIVE = new Set(["contacted", "opened", "clicked"]);
const RANK = { unmatched: 0, locked: 1, active: 2, strong: 3 } as const;

/** Query-friendly account name: "Stratera Inc." → "Stratera". Keeps it capitalised so the parser reads it as a company. */
const accountForQuery = (account: string) => {
  const a = account.replace(/,?\s+(inc|llc|ltd|limited|corp|corporation|gmbh|plc)\.?$/i, "").trim();
  return a.charAt(0).toUpperCase() + a.slice(1);
};

export async function getFaultLines(tenantId: string, dealId: string) {
  const [deal] = await db.select().from(dealsTable).where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId))).limit(1);
  if (!deal) throw new HttpError(404, "Deal not found");
  const rows = await db.select().from(linesT).where(and(eq(linesT.tenantId, tenantId), eq(linesT.dealId, dealId)));
  const ownerIds = rows.map((r) => r.ourOwnerId).filter((x): x is string => Boolean(x));
  const contactIds = rows.map((r) => r.theirContactId).filter((x): x is string => Boolean(x));
  const owners = ownerIds.length ? await db.select().from(ownersTable).where(and(eq(ownersTable.tenantId, tenantId), inArray(ownersTable.id, ownerIds))) : [];
  const contacts = contactIds.length ? await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), inArray(contactsT.id, contactIds))) : [];
  const rel = await contactRelations(tenantId, contactIds);

  const lines = FAULT_LINES.map((def) => {
    const row = rows.find((r) => r.line === def.line);
    const owner = owners.find((o) => o.id === row?.ourOwnerId) ?? null;
    const contact = contacts.find((c) => c.id === row?.theirContactId) ?? null;
    const strength: keyof typeof RANK = !contact ? "unmatched"
      : STRONG.has(contact.stage) ? "strong"
      : ACTIVE.has(contact.stage) ? "active"
      : "locked";
    return {
      line: def.line,
      ourLabel: def.ourLabel,
      theirLabel: def.theirLabel,
      ourOwner: owner ? { id: owner.id, name: owner.name, email: owner.email, avatarUrl: owner.avatarUrl, title: owner.title, createdAt: owner.createdAt.toISOString() } : null,
      theirContact: contact ? serializeContact(contact, rel.lists.get(contact.id) ?? [], rel.enrollments.get(contact.id) ?? []) : null,
      strength,
      searchQuery: def.query(accountForQuery(deal.account)),
    };
  });
  const weakest = [...lines].sort((a, b) => RANK[a.strength] - RANK[b.strength])[0];
  const epicenter = weakest && weakest.strength !== "strong" ? `${weakest.ourLabel} ↔ ${weakest.theirLabel}` : null;
  return { dealId: deal.id, dealName: deal.name, account: deal.account, epicenter, lines };
}

export async function setFaultLine(tenantId: string, dealId: string, input: { line: FaultLineKind; ourOwnerId?: string | null; theirContactId?: string | null; lead?: Partial<Lead> }) {
  const [deal] = await db.select({ id: dealsTable.id }).from(dealsTable).where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId))).limit(1);
  if (!deal) throw new HttpError(404, "Deal not found");
  if (!FAULT_LINES.some((l) => l.line === input.line)) throw new HttpError(400, "Unknown fault line");

  const set: { ourOwnerId?: string | null; theirContactId?: string | null } = {};
  if (input.ourOwnerId !== undefined) {
    if (input.ourOwnerId) {
      const [o] = await db.select({ id: ownersTable.id }).from(ownersTable).where(and(eq(ownersTable.tenantId, tenantId), eq(ownersTable.id, input.ourOwnerId))).limit(1);
      if (!o) throw new HttpError(400, "Unknown owner");
    }
    set.ourOwnerId = input.ourOwnerId;
  }
  if (input.lead?.email) {
    [set.theirContactId] = await upsertContacts(tenantId, [input.lead]);
  } else if (input.theirContactId !== undefined) {
    if (input.theirContactId) {
      const [c] = await db.select({ id: contactsT.id }).from(contactsT).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.id, input.theirContactId))).limit(1);
      if (!c) throw new HttpError(400, "Unknown contact");
    }
    set.theirContactId = input.theirContactId;
  }
  await db.insert(linesT).values({ tenantId, dealId, line: input.line, ...set })
    .onConflictDoUpdate({ target: [linesT.tenantId, linesT.dealId, linesT.line], set: { ...set, updatedAt: new Date() } });
  return getFaultLines(tenantId, dealId);
}
