// 3 Degrees CRM: contacts, lists, drip sequences, sending, tracking signals. Every query is tenant-scoped.
import { and, asc, desc, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import {
  db,
  prospectContactsTable as contactsT,
  prospectListsTable as listsT,
  prospectListMembersTable as membersT,
  outreachSequencesTable as sequencesT,
  outreachEnrollmentsTable as enrollmentsT,
  outreachMessagesTable as messagesT,
  outreachEventsTable as eventsT,
  outreachSettingsTable as settingsT,
  type ProspectContact,
  type OutreachMessage,
  type OutreachEnrollment,
  type SequenceStep,
} from "@workspace/db";
import { newId } from "../lib/ids";
import type { Lead } from "./leads";
import { mailer } from "./mailer";

export const STAGES = ["new", "contacted", "opened", "clicked", "replied", "interested", "meeting", "not_interested", "bounced", "unsubscribed"] as const;
const STAGE_RANK: Record<string, number> = { new: 0, contacted: 1, opened: 2, clicked: 3, replied: 4, interested: 5, meeting: 6, not_interested: 5, bounced: 7, unsubscribed: 8 };
const ENGAGED = new Set(["opened", "clicked", "replied", "interested", "meeting", "not_interested"]);
const REPLIED = new Set(["replied", "interested", "meeting", "not_interested"]);

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
export const dayMs = () => Number(process.env.SEQUENCE_DAY_MS ?? 86_400_000);
export const trackingBaseUrl = () => (
  process.env.PUBLIC_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:8080")
).replace(/\/+$/, "");

export const DEFAULT_STEPS: Omit<SequenceStep, "id">[] = [
  {
    delayDays: 0,
    subject: "Quick question, {{first_name|there}}",
    body: `Hi {{first_name|there}},

I came across {{company|your team}} and your work as {{title|part of the leadership team}}. We help teams like yours [one-line outcome — e.g. cut onboarding time in half].

Would it be worth a 15-minute call to see if it fits {{company|your}} plans this quarter?

{{sender_name}}`,
  },
  {
    delayDays: 3,
    subject: "Re: Quick question, {{first_name|there}}",
    body: `Hi {{first_name|there}},

Just floating this back to the top of your inbox. Happy to send a 2-minute overview instead of a call if that's easier.

{{sender_name}}`,
  },
  {
    delayDays: 4,
    subject: "Re: Quick question, {{first_name|there}}",
    body: `Hi {{first_name|there}},

One idea that's worked for similar teams: [specific, useful idea]. Thought it might be relevant to {{company|you}} either way.

If someone else owns this, I'd be grateful for a pointer.

{{sender_name}}`,
  },
  {
    delayDays: 7,
    subject: "Should I close the loop?",
    body: `Hi {{first_name|there}},

I haven't heard back, so I'll assume the timing isn't right. This is my last email — I won't bother you again.

If things change, just reply to this thread.

All the best,
{{sender_name}}`,
  },
];

type Settings = { fromName: string; fromEmail: string; company: string; dailyLimit: number };

export function renderTemplate(text: string, c: Partial<ProspectContact>, s: Partial<Settings>): string {
  const vars: Record<string, string | null | undefined> = {
    first_name: c.firstName, last_name: c.lastName, full_name: c.fullName, title: c.title, company: c.company,
    domain: c.domain, email: c.email, sender_name: s.fromName, sender_email: s.fromEmail, sender_company: s.company,
  };
  return String(text ?? "").replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/gi, (_m, k: string, fallback?: string) => {
    const v = vars[k.toLowerCase()];
    return v !== undefined && v !== null && String(v).trim() !== "" ? String(v) : fallback ?? "";
  });
}

const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Plain-text body → HTML with tracked links, an open pixel and an unsubscribe footer. */
export function toTrackedHtml(text: string, trackingId: string, base = trackingBaseUrl()): string {
  const linked = escHtml(text).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${base}/api/t/c/${trackingId}?u=${encodeURIComponent(url.replace(/&amp;/g, "&"))}">${url}</a>`);
  const paras = linked.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("\n");
  return `${paras}
<p style="color:#98a2b3;font-size:12px">Not relevant? <a href="${base}/api/u/${trackingId}" style="color:#98a2b3">Unsubscribe</a></p>
<img src="${base}/api/t/o/${trackingId}.gif" width="1" height="1" alt="" style="display:none">`;
}

// ───────────────────────── Settings ─────────────────────────

export async function getSettings(tenantId: string): Promise<Settings> {
  const [row] = await db.select().from(settingsT).where(eq(settingsT.tenantId, tenantId)).limit(1);
  return { fromName: row?.fromName ?? "", fromEmail: row?.fromEmail ?? "", company: row?.company ?? "", dailyLimit: row?.dailyLimit ?? 50 };
}

export async function updateSettings(tenantId: string, patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings(tenantId);
  const next = { ...current, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
  await db.insert(settingsT).values({ tenantId, ...next }).onConflictDoUpdate({ target: settingsT.tenantId, set: next });
  return next;
}

export const settingsView = (s: Settings) => ({ ...s, mailer: mailer.kind, simulatedSending: mailer.simulated, trackingBaseUrl: trackingBaseUrl() });

// ───────────────────────── Contacts ─────────────────────────

export async function upsertContacts(tenantId: string, leads: Partial<Lead>[], origin: { searchId?: string | null; query?: string | null } = {}): Promise<string[]> {
  const ids: string[] = [];
  for (const lead of leads) {
    const email = String(lead.email ?? "").toLowerCase().trim();
    if (!email || !email.includes("@")) continue;
    const fields = {
      firstName: lead.firstName ?? null,
      lastName: lead.lastName ?? null,
      fullName: lead.fullName || [lead.firstName, lead.lastName].filter(Boolean).join(" ") || null,
      title: lead.title ?? null,
      company: lead.company ?? null,
      domain: lead.domain || email.split("@")[1] || null,
      linkedinUrl: lead.linkedinUrl ?? null,
      phone: lead.phone ?? null,
      location: lead.location ?? null,
      seniority: lead.seniority ?? null,
      department: lead.department ?? null,
    };
    const scored = lead.confidence != null ? {
      confidence: lead.confidence, band: lead.band ?? null, verification: lead.verification?.status ?? null,
      why: lead.why ?? [], sources: (lead.sources ?? []).map((s) => ({ domain: s.domain, uri: s.uri, lastSeen: s.lastSeen ?? undefined })),
    } : {};
    const [existing] = await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.email, email))).limit(1);
    if (!existing) {
      const id = newId("pc");
      await db.insert(contactsT).values({ id, tenantId, email, ...fields, ...scored, originSearchId: origin.searchId ?? lead.searchId ?? null, originQuery: origin.query ?? null })
        .onConflictDoNothing();
      const [row] = await db.select({ id: contactsT.id }).from(contactsT).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.email, email))).limit(1);
      if (row) ids.push(row.id);
    } else {
      // Fill gaps; refresh the score when the new reading carries a verification.
      const fill = Object.fromEntries(Object.entries(fields).filter(([k, v]) => v && !existing[k as keyof typeof existing]));
      const refresh = lead.verification?.status || existing.confidence == null ? scored : {};
      if (Object.keys(fill).length || Object.keys(refresh).length) {
        await db.update(contactsT).set({ ...fill, ...refresh }).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.id, existing.id)));
      }
      ids.push(existing.id);
    }
  }
  return ids;
}

const brief = (c: ProspectContact | undefined | null) =>
  c ? { id: c.id, email: c.email, fullName: c.fullName, title: c.title, company: c.company, stage: c.stage } : null;

function serializeEnrollment(e: OutreachEnrollment, extra: Record<string, unknown> = {}) {
  return {
    id: e.id, sequenceId: e.sequenceId, contactId: e.contactId, listId: e.listId, currentStep: e.currentStep, status: e.status,
    nextSendAt: iso(e.nextSendAt), enrolledAt: e.enrolledAt.toISOString(), endedAt: iso(e.endedAt), ...extra,
  };
}

function serializeContact(c: ProspectContact, lists: { id: string; name: string }[], enrollments: ReturnType<typeof serializeEnrollment>[], addedAt?: Date | null) {
  return {
    id: c.id, email: c.email, firstName: c.firstName, lastName: c.lastName, fullName: c.fullName, title: c.title, company: c.company,
    domain: c.domain, linkedinUrl: c.linkedinUrl, location: c.location, seniority: c.seniority, confidence: c.confidence, band: c.band,
    verification: c.verification, why: c.why ?? [], sources: c.sources ?? [], stage: c.stage, unsubscribed: c.unsubscribed, notes: c.notes,
    originQuery: c.originQuery, lastActivityAt: iso(c.lastActivityAt), addedAt: iso(addedAt ?? null), lists, enrollments, createdAt: c.createdAt.toISOString(),
  };
}

/** Lists + enrollments for a set of contacts, keyed by contact id. */
async function contactRelations(tenantId: string, contactIds: string[]) {
  const lists = new Map<string, { id: string; name: string }[]>();
  const enrollments = new Map<string, ReturnType<typeof serializeEnrollment>[]>();
  if (!contactIds.length) return { lists, enrollments };
  const ms = await db.select({ contactId: membersT.contactId, id: listsT.id, name: listsT.name }).from(membersT)
    .innerJoin(listsT, and(eq(listsT.id, membersT.listId), eq(listsT.tenantId, tenantId)))
    .where(and(eq(membersT.tenantId, tenantId), inArray(membersT.contactId, contactIds)));
  for (const m of ms) lists.set(m.contactId, [...(lists.get(m.contactId) ?? []), { id: m.id, name: m.name }]);
  const es = await db.select({ e: enrollmentsT, sequenceName: sequencesT.name }).from(enrollmentsT)
    .leftJoin(sequencesT, and(eq(sequencesT.id, enrollmentsT.sequenceId), eq(sequencesT.tenantId, tenantId)))
    .where(and(eq(enrollmentsT.tenantId, tenantId), inArray(enrollmentsT.contactId, contactIds)))
    .orderBy(asc(enrollmentsT.enrolledAt));
  for (const { e, sequenceName } of es) enrollments.set(e.contactId, [...(enrollments.get(e.contactId) ?? []), serializeEnrollment(e, { sequenceName })]);
  return { lists, enrollments };
}

export async function getContact(tenantId: string, id: string) {
  const [c] = await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.id, id))).limit(1);
  if (!c) throw new HttpError(404, "Contact not found");
  const rel = await contactRelations(tenantId, [id]);
  const events = await db.select().from(eventsT).where(and(eq(eventsT.tenantId, tenantId), eq(eventsT.contactId, id))).orderBy(desc(eventsT.at)).limit(200);
  const messages = await db.select().from(messagesT).where(and(eq(messagesT.tenantId, tenantId), eq(messagesT.contactId, id))).orderBy(desc(messagesT.createdAt)).limit(100);
  return {
    ...serializeContact(c, rel.lists.get(id) ?? [], rel.enrollments.get(id) ?? []),
    events: events.map((e) => serializeEvent(e)),
    messages: messages.map((m) => serializeMessage(m)),
  };
}

export async function updateContact(tenantId: string, id: string, patch: { stage?: string; notes?: string; firstName?: string; lastName?: string; title?: string; company?: string }) {
  const [c] = await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.id, id))).limit(1);
  if (!c) throw new HttpError(404, "Contact not found");
  const set: Partial<ProspectContact> = {};
  for (const k of ["notes", "firstName", "lastName", "title", "company"] as const) if (patch[k] !== undefined) set[k] = patch[k]!;
  if (patch.firstName !== undefined || patch.lastName !== undefined) {
    set.fullName = [patch.firstName ?? c.firstName, patch.lastName ?? c.lastName].filter(Boolean).join(" ");
  }
  if (patch.stage && (STAGES as readonly string[]).includes(patch.stage) && patch.stage !== c.stage) {
    set.stage = patch.stage;
    set.stageManual = true;
    if (patch.stage === "unsubscribed") set.unsubscribed = true;
    await logEvent(tenantId, "stage_changed", { contactId: id, meta: { stage: patch.stage } });
    if (REPLIED.has(patch.stage)) await stopEnrollments(tenantId, id, "replied");
    if (patch.stage === "unsubscribed") await stopEnrollments(tenantId, id, "unsubscribed");
  }
  if (Object.keys(set).length) await db.update(contactsT).set(set).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.id, id)));
  return getContact(tenantId, id);
}

// ───────────────────────── Lists ─────────────────────────

async function listStats(tenantId: string, listIds: string[]) {
  const stats = new Map<string, { size: number; contacted: number; opened: number; replied: number; verified: number }>();
  if (!listIds.length) return stats;
  const rows = await db.select({ listId: membersT.listId, stage: contactsT.stage, verification: contactsT.verification }).from(membersT)
    .innerJoin(contactsT, and(eq(contactsT.id, membersT.contactId), eq(contactsT.tenantId, tenantId)))
    .where(and(eq(membersT.tenantId, tenantId), inArray(membersT.listId, listIds)));
  for (const id of listIds) stats.set(id, { size: 0, contacted: 0, opened: 0, replied: 0, verified: 0 });
  for (const r of rows) {
    const s = stats.get(r.listId)!;
    s.size++;
    if ((STAGE_RANK[r.stage] ?? 0) >= 1) s.contacted++;
    if (ENGAGED.has(r.stage)) s.opened++;
    if (REPLIED.has(r.stage)) s.replied++;
    if (r.verification === "valid") s.verified++;
  }
  return stats;
}

const serializeList = (l: typeof listsT.$inferSelect, s?: { size: number; contacted: number; opened: number; replied: number; verified: number }) => ({
  id: l.id, name: l.name, description: l.description, query: l.query, dealId: l.dealId,
  size: s?.size ?? 0, contacted: s?.contacted ?? 0, opened: s?.opened ?? 0, replied: s?.replied ?? 0, verified: s?.verified ?? 0,
  createdAt: l.createdAt.toISOString(), updatedAt: l.updatedAt.toISOString(),
});

export async function listLists(tenantId: string, dealId?: string) {
  const conds = [eq(listsT.tenantId, tenantId)];
  if (dealId) conds.push(eq(listsT.dealId, dealId));
  const rows = await db.select().from(listsT).where(and(...conds)).orderBy(desc(listsT.updatedAt));
  const stats = await listStats(tenantId, rows.map((r) => r.id));
  return rows.map((r) => serializeList(r, stats.get(r.id)));
}

export async function createList(tenantId: string, input: { name: string; description?: string; query?: string | null; dealId?: string | null }) {
  const id = newId("plist");
  const [row] = await db.insert(listsT).values({
    id, tenantId, name: input.name.trim() || "Untitled list", description: input.description ?? "", query: input.query ?? null, dealId: input.dealId ?? null,
  }).returning();
  return serializeList(row!);
}

export async function getList(tenantId: string, id: string) {
  const [l] = await db.select().from(listsT).where(and(eq(listsT.tenantId, tenantId), eq(listsT.id, id))).limit(1);
  if (!l) throw new HttpError(404, "List not found");
  const rows = await db.select({ c: contactsT, addedAt: membersT.addedAt }).from(membersT)
    .innerJoin(contactsT, and(eq(contactsT.id, membersT.contactId), eq(contactsT.tenantId, tenantId)))
    .where(and(eq(membersT.tenantId, tenantId), eq(membersT.listId, id)))
    .orderBy(desc(membersT.addedAt));
  const rel = await contactRelations(tenantId, rows.map((r) => r.c.id));
  const stats = await listStats(tenantId, [id]);
  return {
    ...serializeList(l, stats.get(id)),
    contacts: rows.map(({ c, addedAt }) => serializeContact(c, rel.lists.get(c.id) ?? [], rel.enrollments.get(c.id) ?? [], addedAt)),
  };
}

export async function updateList(tenantId: string, id: string, patch: { name?: string; description?: string }) {
  const set: Record<string, string> = {};
  if (patch.name?.trim()) set.name = patch.name.trim();
  if (patch.description !== undefined) set.description = patch.description;
  const [row] = await db.update(listsT).set({ ...set, updatedAt: new Date() }).where(and(eq(listsT.tenantId, tenantId), eq(listsT.id, id))).returning();
  if (!row) throw new HttpError(404, "List not found");
  const stats = await listStats(tenantId, [id]);
  return serializeList(row, stats.get(id));
}

export async function deleteList(tenantId: string, id: string) {
  await db.delete(membersT).where(and(eq(membersT.tenantId, tenantId), eq(membersT.listId, id)));
  await db.delete(listsT).where(and(eq(listsT.tenantId, tenantId), eq(listsT.id, id)));
}

export async function addToList(tenantId: string, listIdOrNew: string, input: { name?: string; query?: string; searchId?: string; dealId?: string; leads?: Partial<Lead>[]; contactIds?: string[] }) {
  let listId = listIdOrNew;
  if (listId === "new") {
    if (!input.name?.trim()) throw new HttpError(400, "Give the new list a name");
    listId = (await createList(tenantId, { name: input.name, query: input.query ?? null, dealId: input.dealId ?? null })).id;
  } else {
    const [l] = await db.select({ id: listsT.id }).from(listsT).where(and(eq(listsT.tenantId, tenantId), eq(listsT.id, listId))).limit(1);
    if (!l) throw new HttpError(404, "List not found");
  }
  const fromLeads = await upsertContacts(tenantId, input.leads ?? [], { searchId: input.searchId, query: input.query });
  // Only accept contact ids that belong to this tenant.
  const given = input.contactIds?.length
    ? (await db.select({ id: contactsT.id }).from(contactsT).where(and(eq(contactsT.tenantId, tenantId), inArray(contactsT.id, input.contactIds)))).map((r) => r.id)
    : [];
  const ids = [...new Set([...fromLeads, ...given])];
  let added = 0;
  if (ids.length) {
    const inserted = await db.insert(membersT).values(ids.map((contactId) => ({ tenantId, listId, contactId, searchId: input.searchId ?? null })))
      .onConflictDoNothing().returning({ contactId: membersT.contactId });
    added = inserted.length;
  }
  await db.update(listsT).set({ updatedAt: new Date() }).where(and(eq(listsT.tenantId, tenantId), eq(listsT.id, listId)));
  const [l] = await db.select().from(listsT).where(eq(listsT.id, listId)).limit(1);
  const stats = await listStats(tenantId, [listId]);
  return { added, already: ids.length - added, contactIds: ids, list: serializeList(l!, stats.get(listId)) };
}

export async function removeFromList(tenantId: string, listId: string, contactIds: string[]) {
  if (!contactIds.length) return;
  await db.delete(membersT).where(and(eq(membersT.tenantId, tenantId), eq(membersT.listId, listId), inArray(membersT.contactId, contactIds)));
}

// ───────────────────────── Sequences ─────────────────────────

function normalizeSteps(steps?: Partial<SequenceStep>[] | null): SequenceStep[] {
  const source: Partial<SequenceStep>[] = steps?.length ? steps : DEFAULT_STEPS;
  return source.map((s, i) => ({
    id: s.id || newId("stp"),
    delayDays: i === 0 ? Math.max(0, Number(s.delayDays) || 0) : Math.max(0, Number(s.delayDays ?? 3)),
    subject: String(s.subject ?? ""),
    body: String(s.body ?? ""),
  }));
}

async function sequenceStats(tenantId: string, ids: string[]) {
  const out = new Map<string, Record<string, number>>();
  if (!ids.length) return out;
  const ens = await db.select({ sequenceId: enrollmentsT.sequenceId, status: enrollmentsT.status }).from(enrollmentsT)
    .where(and(eq(enrollmentsT.tenantId, tenantId), inArray(enrollmentsT.sequenceId, ids)));
  const msgs = await db.select({ sequenceId: messagesT.sequenceId, contactId: messagesT.contactId, openedAt: messagesT.openedAt, clickedAt: messagesT.clickedAt })
    .from(messagesT).where(and(eq(messagesT.tenantId, tenantId), inArray(messagesT.sequenceId, ids), eq(messagesT.status, "sent")));
  for (const id of ids) {
    const e = ens.filter((x) => x.sequenceId === id);
    const m = msgs.filter((x) => x.sequenceId === id);
    const uniq = (pred: (x: (typeof m)[number]) => unknown) => new Set(m.filter(pred).map((x) => x.contactId)).size;
    const contacted = uniq(() => true);
    const count = (s: string) => e.filter((x) => x.status === s).length;
    const st = {
      enrolled: e.length, active: count("active"), finished: count("finished"), sent: m.length, contacted,
      opened: uniq((x) => x.openedAt), clicked: uniq((x) => x.clickedAt), replied: count("replied"), bounced: count("bounced"), unsubscribed: count("unsubscribed"),
    };
    const rate = (n: number) => (contacted ? Math.round((n / contacted) * 100) : 0);
    out.set(id, { ...st, openRate: rate(st.opened), clickRate: rate(st.clicked), replyRate: rate(st.replied) });
  }
  return out;
}

const serializeSequence = (s: typeof sequencesT.$inferSelect, stats?: Record<string, number>) => ({
  id: s.id, name: s.name, status: s.status as "active" | "paused", steps: s.steps,
  stats: stats ?? { enrolled: 0, active: 0, finished: 0, sent: 0, contacted: 0, opened: 0, clicked: 0, replied: 0, bounced: 0, unsubscribed: 0, openRate: 0, clickRate: 0, replyRate: 0 },
  createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
});

export async function listSequences(tenantId: string) {
  const rows = await db.select().from(sequencesT).where(eq(sequencesT.tenantId, tenantId)).orderBy(desc(sequencesT.updatedAt));
  const stats = await sequenceStats(tenantId, rows.map((r) => r.id));
  return rows.map((r) => serializeSequence(r, stats.get(r.id)));
}

export async function createSequence(tenantId: string, input: { name: string; steps?: Partial<SequenceStep>[] }) {
  const [row] = await db.insert(sequencesT).values({ id: newId("seq"), tenantId, name: input.name.trim() || "New sequence", steps: normalizeSteps(input.steps) }).returning();
  return serializeSequence(row!);
}

export async function getSequence(tenantId: string, id: string) {
  const [s] = await db.select().from(sequencesT).where(and(eq(sequencesT.tenantId, tenantId), eq(sequencesT.id, id))).limit(1);
  if (!s) throw new HttpError(404, "Sequence not found");
  const stats = await sequenceStats(tenantId, [id]);
  const ens = await db.select({ e: enrollmentsT, c: contactsT }).from(enrollmentsT)
    .leftJoin(contactsT, and(eq(contactsT.id, enrollmentsT.contactId), eq(contactsT.tenantId, tenantId)))
    .where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.sequenceId, id)))
    .orderBy(desc(enrollmentsT.enrolledAt));
  const lastMsgs = await db.select().from(messagesT)
    .where(and(eq(messagesT.tenantId, tenantId), eq(messagesT.sequenceId, id), eq(messagesT.status, "sent")))
    .orderBy(desc(messagesT.sentAt));
  const lastBy = new Map<string, OutreachMessage>();
  for (const m of lastMsgs) if (!lastBy.has(m.enrollmentId)) lastBy.set(m.enrollmentId, m);
  return {
    ...serializeSequence(s, stats.get(id)),
    enrollments: ens.map(({ e, c }) => {
      const last = lastBy.get(e.id);
      return serializeEnrollment(e, {
        sequenceName: s.name, contact: brief(c),
        lastMessage: last ? { subject: last.subject, sentAt: iso(last.sentAt), opens: last.opens } : null,
      });
    }),
  };
}

export async function updateSequence(tenantId: string, id: string, patch: { name?: string; status?: "active" | "paused"; steps?: Partial<SequenceStep>[] }) {
  const set: Partial<typeof sequencesT.$inferInsert> = {};
  if (patch.name?.trim()) set.name = patch.name.trim();
  if (patch.status) set.status = patch.status;
  if (patch.steps?.length) set.steps = normalizeSteps(patch.steps);
  const [row] = await db.update(sequencesT).set({ ...set, updatedAt: new Date() }).where(and(eq(sequencesT.tenantId, tenantId), eq(sequencesT.id, id))).returning();
  if (!row) throw new HttpError(404, "Sequence not found");
  // Steps removed past someone's position: they're done.
  await db.update(enrollmentsT).set({ status: "finished", nextSendAt: null, endedAt: new Date() })
    .where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.sequenceId, id), eq(enrollmentsT.status, "active"), sql`${enrollmentsT.currentStep} >= ${row.steps.length}`));
  return getSequence(tenantId, id);
}

export async function deleteSequence(tenantId: string, id: string) {
  await db.update(enrollmentsT).set({ status: "stopped", nextSendAt: null, endedAt: new Date() })
    .where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.sequenceId, id), inArray(enrollmentsT.status, ["active", "paused"])));
  await db.delete(sequencesT).where(and(eq(sequencesT.tenantId, tenantId), eq(sequencesT.id, id)));
}

export async function enroll(tenantId: string, sequenceId: string, input: { contactIds?: string[]; listId?: string }) {
  const [s] = await db.select().from(sequencesT).where(and(eq(sequencesT.tenantId, tenantId), eq(sequencesT.id, sequenceId))).limit(1);
  if (!s) throw new HttpError(404, "Sequence not found");
  const ids = new Set(input.contactIds ?? []);
  if (input.listId && !input.contactIds?.length) {
    const ms = await db.select({ contactId: membersT.contactId }).from(membersT).where(and(eq(membersT.tenantId, tenantId), eq(membersT.listId, input.listId)));
    for (const m of ms) ids.add(m.contactId);
  }
  const result = { enrolled: 0, skipped: [] as { name: string; reason: string }[] };
  if (!ids.size) return result;
  const contacts = await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), inArray(contactsT.id, [...ids])));
  const existing = await db.select().from(enrollmentsT).where(and(eq(enrollmentsT.tenantId, tenantId), inArray(enrollmentsT.contactId, [...ids])));
  const first = Date.now() + (s.steps[0]?.delayDays ?? 0) * dayMs();
  let i = 0;
  for (const c of contacts) {
    const name = c.fullName || c.email;
    const mine = existing.filter((e) => e.contactId === c.id);
    if (c.unsubscribed || c.stage === "unsubscribed") { result.skipped.push({ name, reason: "unsubscribed" }); continue; }
    if (c.stage === "bounced" || c.verification === "invalid") { result.skipped.push({ name, reason: "email invalid / bounced" }); continue; }
    if (mine.some((e) => e.status === "active")) { result.skipped.push({ name, reason: "already in an active sequence" }); continue; }
    if (mine.some((e) => e.sequenceId === sequenceId)) { result.skipped.push({ name, reason: "already went through this sequence" }); continue; }
    // Stagger first sends so a whole list doesn't leave in the same second.
    await db.insert(enrollmentsT).values({
      id: newId("enr"), tenantId, sequenceId, contactId: c.id, listId: input.listId ?? null, currentStep: 0, status: "active",
      nextSendAt: new Date(first + i * 20_000),
    });
    await logEvent(tenantId, "enrolled", { contactId: c.id, sequenceId });
    result.enrolled++;
    i++;
  }
  await db.update(sequencesT).set({ updatedAt: new Date() }).where(eq(sequencesT.id, sequenceId));
  return result;
}

export async function enrollmentAction(tenantId: string, id: string, action: "pause" | "resume" | "stop" | "send_now") {
  const [e] = await db.select().from(enrollmentsT).where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.id, id))).limit(1);
  if (!e) throw new HttpError(404, "Enrollment not found");
  let set: Partial<OutreachEnrollment> = {};
  if (action === "pause" && e.status === "active") set = { status: "paused" };
  else if (action === "resume" && e.status === "paused") set = { status: "active", nextSendAt: e.nextSendAt ?? new Date() };
  else if (action === "stop" && ["active", "paused"].includes(e.status)) set = { status: "stopped", nextSendAt: null, endedAt: new Date() };
  else if (action === "send_now" && e.status === "active") set = { nextSendAt: new Date() };
  if (Object.keys(set).length) await db.update(enrollmentsT).set(set).where(eq(enrollmentsT.id, id));
  if (action === "send_now") await tick({ tenantId });
  const [row] = await db.select().from(enrollmentsT).where(eq(enrollmentsT.id, id)).limit(1);
  return serializeEnrollment(row!);
}

async function stopEnrollments(tenantId: string, contactId: string, status: string) {
  await db.update(enrollmentsT).set({ status, nextSendAt: null, endedAt: new Date() })
    .where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.contactId, contactId), eq(enrollmentsT.status, "active")));
}

// ───────────────────────── Sending ─────────────────────────

let ticking = false;
/** Send every due step (optionally for one tenant). Safe to run on several servers: each enrollment is claimed atomically. */
export async function tick({ tenantId }: { tenantId?: string } = {}): Promise<{ sent: number }> {
  if (ticking && !tenantId) return { sent: 0 };
  if (!tenantId) ticking = true;
  let sent = 0;
  try {
    const now = new Date();
    const conds = [eq(enrollmentsT.status, "active"), isNotNull(enrollmentsT.nextSendAt), lte(enrollmentsT.nextSendAt, now)];
    if (tenantId) conds.push(eq(enrollmentsT.tenantId, tenantId));
    const due = await db.select().from(enrollmentsT).where(and(...conds)).orderBy(asc(enrollmentsT.nextSendAt)).limit(200);
    const sentToday = new Map<string, number>();
    const settingsCache = new Map<string, Settings>();
    for (const e of due) {
      // Claim: only one worker gets to move this enrollment forward.
      const claimed = await db.update(enrollmentsT).set({ nextSendAt: null })
        .where(and(eq(enrollmentsT.id, e.id), eq(enrollmentsT.status, "active"), eq(enrollmentsT.nextSendAt, e.nextSendAt!)))
        .returning({ id: enrollmentsT.id });
      if (!claimed.length) continue;

      const st = settingsCache.get(e.tenantId) ?? (await getSettings(e.tenantId));
      settingsCache.set(e.tenantId, st);
      if (!sentToday.has(e.tenantId)) {
        const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);
        const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(messagesT)
          .where(and(eq(messagesT.tenantId, e.tenantId), eq(messagesT.status, "sent"), sql`${messagesT.sentAt} >= ${startOfDay}`));
        sentToday.set(e.tenantId, r?.n ?? 0);
      }
      const release = (at: Date | null) => db.update(enrollmentsT).set({ nextSendAt: at }).where(eq(enrollmentsT.id, e.id));
      if ((sentToday.get(e.tenantId) ?? 0) >= st.dailyLimit) { await release(new Date(Date.now() + 60 * 60_000)); continue; }

      const [s] = await db.select().from(sequencesT).where(and(eq(sequencesT.tenantId, e.tenantId), eq(sequencesT.id, e.sequenceId))).limit(1);
      const [c] = await db.select().from(contactsT).where(and(eq(contactsT.tenantId, e.tenantId), eq(contactsT.id, e.contactId))).limit(1);
      if (!s || !c) { await db.update(enrollmentsT).set({ status: "stopped", endedAt: new Date() }).where(eq(enrollmentsT.id, e.id)); continue; }
      if (s.status === "paused") { await release(e.nextSendAt); continue; }
      if (c.unsubscribed) { await db.update(enrollmentsT).set({ status: "unsubscribed", endedAt: new Date() }).where(eq(enrollmentsT.id, e.id)); continue; }
      const step = s.steps[e.currentStep];
      if (!step) { await db.update(enrollmentsT).set({ status: "finished", endedAt: new Date() }).where(eq(enrollmentsT.id, e.id)); continue; }

      const ok = await sendStep(e, s.id, c, step, st);
      if (ok) { sent++; sentToday.set(e.tenantId, (sentToday.get(e.tenantId) ?? 0) + 1); }
      const nextIdx = e.currentStep + 1;
      const next = s.steps[nextIdx];
      await db.update(enrollmentsT).set(next
        ? { currentStep: nextIdx, nextSendAt: new Date(Date.now() + next.delayDays * dayMs()) }
        : { currentStep: nextIdx, status: "finished", nextSendAt: null, endedAt: new Date() })
        .where(eq(enrollmentsT.id, e.id));
    }
  } finally {
    if (!tenantId) ticking = false;
  }
  return { sent };
}

async function sendStep(e: OutreachEnrollment, sequenceId: string, c: ProspectContact, step: SequenceStep, st: Settings): Promise<boolean> {
  const trackingId = newId("trk").slice(4) + newId("x").slice(2);
  const subject = renderTemplate(step.subject, c, st);
  const text = renderTemplate(step.body, c, st);
  const id = newId("msg");
  await db.insert(messagesT).values({
    id, tenantId: e.tenantId, trackingId, enrollmentId: e.id, sequenceId, contactId: c.id, stepIndex: e.currentStep,
    toEmail: c.email, fromEmail: st.fromEmail || null, subject, text, status: "sending", simulated: mailer.simulated,
  });
  try {
    const r = await mailer.send({ to: c.email, from: st.fromEmail, fromName: st.fromName, subject, text, html: toTrackedHtml(text, trackingId) });
    const now = new Date();
    await db.update(messagesT).set({ status: "sent", sentAt: now, providerId: r.id ?? null }).where(eq(messagesT.id, id));
    await db.update(contactsT).set({
      lastActivityAt: now,
      ...(!c.stageManual && (STAGE_RANK[c.stage] ?? 0) < 1 ? { stage: "contacted" } : {}),
    }).where(eq(contactsT.id, c.id));
    await logEvent(e.tenantId, "sent", { contactId: c.id, sequenceId, messageId: id, meta: { step: e.currentStep + 1, subject } });
    return true;
  } catch (err) {
    await db.update(messagesT).set({ status: "failed", error: (err as Error).message }).where(eq(messagesT.id, id));
    await logEvent(e.tenantId, "failed", { contactId: c.id, sequenceId, messageId: id, meta: { error: (err as Error).message } });
    return false;
  }
}

// ───────────────────────── Signals ─────────────────────────

export async function logEvent(tenantId: string, type: string, x: { contactId?: string | null; sequenceId?: string | null; messageId?: string | null; meta?: Record<string, unknown> | null } = {}) {
  await db.insert(eventsT).values({ id: newId("evt"), tenantId, type, contactId: x.contactId ?? null, sequenceId: x.sequenceId ?? null, messageId: x.messageId ?? null, meta: x.meta ?? null });
}

export type Signal = "opened" | "clicked" | "replied" | "bounced" | "unsubscribed";

/** Record a signal for a message, located by id (tenant-scoped) or by tracking id (public pixel / links). */
export async function recordSignal(type: Signal, where: { tenantId: string; messageId: string } | { trackingId: string }, meta: Record<string, unknown> = {}) {
  const [m] = "trackingId" in where
    ? await db.select().from(messagesT).where(eq(messagesT.trackingId, where.trackingId)).limit(1)
    : await db.select().from(messagesT).where(and(eq(messagesT.tenantId, where.tenantId), eq(messagesT.id, where.messageId))).limit(1);
  if (!m) return null;
  const tenantId = m.tenantId;
  const now = new Date();
  const [c] = await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), eq(contactsT.id, m.contactId))).limit(1);
  const bump = (stage: string) => (c && !c.stageManual && (STAGE_RANK[stage] ?? 0) > (STAGE_RANK[c.stage] ?? 0) ? { stage } : {});

  if (type === "opened") {
    await db.update(messagesT).set({ opens: sql`${messagesT.opens} + 1`, openedAt: m.openedAt ?? now }).where(eq(messagesT.id, m.id));
    if (c) await db.update(contactsT).set({ ...bump("opened"), lastActivityAt: now }).where(eq(contactsT.id, c.id));
  } else if (type === "clicked") {
    await db.update(messagesT).set({ clicks: sql`${messagesT.clicks} + 1`, clickedAt: m.clickedAt ?? now, openedAt: m.openedAt ?? now }).where(eq(messagesT.id, m.id));
    if (c) await db.update(contactsT).set({ ...bump("clicked"), lastActivityAt: now }).where(eq(contactsT.id, c.id));
  } else if (type === "replied") {
    await db.update(messagesT).set({ repliedAt: m.repliedAt ?? now }).where(eq(messagesT.id, m.id));
    if (c) {
      await db.update(contactsT).set({ ...bump("replied"), lastActivityAt: now }).where(eq(contactsT.id, c.id));
      await stopEnrollments(tenantId, c.id, "replied");
    }
  } else if (type === "bounced") {
    await db.update(messagesT).set({ bouncedAt: m.bouncedAt ?? now }).where(eq(messagesT.id, m.id));
    if (c) {
      await db.update(contactsT).set({ stage: "bounced", verification: "invalid", lastActivityAt: now }).where(eq(contactsT.id, c.id));
      await stopEnrollments(tenantId, c.id, "bounced");
    }
  } else if (type === "unsubscribed") {
    if (c) {
      await db.update(contactsT).set({ stage: "unsubscribed", unsubscribed: true, lastActivityAt: now }).where(eq(contactsT.id, c.id));
      await stopEnrollments(tenantId, c.id, "unsubscribed");
    }
  }
  // Only the first open per message is worth a feed entry; repeats just bump the counter.
  if (type !== "opened" || m.opens === 0) {
    await logEvent(tenantId, type, { contactId: m.contactId, sequenceId: m.sequenceId, messageId: m.id, meta: { subject: m.subject, ...meta } });
  }
  return m;
}

function serializeEvent(e: typeof eventsT.$inferSelect, extra: Record<string, unknown> = {}) {
  return { id: e.id, type: e.type, contactId: e.contactId, sequenceId: e.sequenceId, messageId: e.messageId, meta: e.meta ?? null, at: e.at.toISOString(), ...extra };
}

function serializeMessage(m: OutreachMessage, extra: Record<string, unknown> = {}) {
  return {
    id: m.id, sequenceId: m.sequenceId, contactId: m.contactId, stepIndex: m.stepIndex, to: m.toEmail, subject: m.subject, text: m.text,
    status: m.status, error: m.error, simulated: m.simulated, opens: m.opens, clicks: m.clicks,
    sentAt: iso(m.sentAt), openedAt: iso(m.openedAt), clickedAt: iso(m.clickedAt), repliedAt: iso(m.repliedAt), bouncedAt: iso(m.bouncedAt), ...extra,
  };
}

export async function activity(tenantId: string) {
  const events = await db.select().from(eventsT).where(eq(eventsT.tenantId, tenantId)).orderBy(desc(eventsT.at)).limit(100);
  const sent = await db.select().from(messagesT).where(and(eq(messagesT.tenantId, tenantId), inArray(messagesT.status, ["sent", "failed"])))
    .orderBy(desc(messagesT.createdAt)).limit(100);
  const upcoming = await db.select().from(enrollmentsT)
    .where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.status, "active"), isNotNull(enrollmentsT.nextSendAt)))
    .orderBy(asc(enrollmentsT.nextSendAt)).limit(50);
  const contactIds = [...new Set([...events.map((e) => e.contactId), ...sent.map((m) => m.contactId), ...upcoming.map((u) => u.contactId)].filter((x): x is string => Boolean(x)))];
  const contacts = contactIds.length ? await db.select().from(contactsT).where(and(eq(contactsT.tenantId, tenantId), inArray(contactsT.id, contactIds))) : [];
  const seqs = await db.select().from(sequencesT).where(eq(sequencesT.tenantId, tenantId));
  const cById = new Map(contacts.map((c) => [c.id, c]));
  const sById = new Map(seqs.map((s) => [s.id, s]));
  const settings = await getSettings(tenantId);
  return {
    events: events.map((e) => serializeEvent(e, { contact: brief(cById.get(e.contactId ?? "")), sequenceName: sById.get(e.sequenceId ?? "")?.name ?? null })),
    sent: sent.map((m) => serializeMessage(m, { contact: brief(cById.get(m.contactId)), sequenceName: sById.get(m.sequenceId)?.name ?? null })),
    upcoming: upcoming.map((u) => {
      const s = sById.get(u.sequenceId);
      const c = cById.get(u.contactId);
      const step = s?.steps[u.currentStep];
      return {
        enrollmentId: u.id, at: u.nextSendAt!.toISOString(), step: u.currentStep + 1, steps: s?.steps.length ?? 0,
        sequenceId: u.sequenceId, sequenceName: s?.name ?? null, subject: c && step ? renderTemplate(step.subject, c, settings) : "", contact: brief(c),
      };
    }),
  };
}

export async function overview(tenantId: string) {
  const count = async (t: typeof contactsT | typeof listsT | typeof sequencesT) => {
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(t).where(eq(t.tenantId, tenantId));
    return r?.n ?? 0;
  };
  const [contacts, lists, sequences] = await Promise.all([count(contactsT), count(listsT), count(sequencesT)]);
  const [active] = await db.select({ n: sql<number>`count(*)::int` }).from(enrollmentsT).where(and(eq(enrollmentsT.tenantId, tenantId), eq(enrollmentsT.status, "active")));
  const [m] = await db.select({
    sent: sql<number>`count(*)::int`,
    contacted: sql<number>`count(distinct ${messagesT.contactId})::int`,
    opened: sql<number>`count(distinct case when ${messagesT.openedAt} is not null then ${messagesT.contactId} end)::int`,
  }).from(messagesT).where(and(eq(messagesT.tenantId, tenantId), eq(messagesT.status, "sent")));
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(contactsT)
    .where(and(eq(contactsT.tenantId, tenantId), inArray(contactsT.stage, [...REPLIED])));
  const contacted = m?.contacted ?? 0;
  const replied = r?.n ?? 0;
  return {
    contacts, lists, sequences, activeEnrollments: active?.n ?? 0, sent: m?.sent ?? 0, contacted, opened: m?.opened ?? 0, replied,
    openRate: contacted ? Math.round(((m?.opened ?? 0) / contacted) * 100) : 0,
    replyRate: contacted ? Math.round((replied / contacted) * 100) : 0,
  };
}

export const contactBrief = brief;
export { serializeContact, contactRelations };
