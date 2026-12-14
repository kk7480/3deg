// 3 Degrees API: prospecting search (streamed), lists, contacts, sequences, signals, Fault-Line Map.
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, prospectSearchesTable, prospectContactsTable } from "@workspace/db";
import {
  VerifyProspectEmailsBody,
  ListProspectListsQueryParams,
  CreateProspectListBody,
  UpdateProspectListBody,
  AddProspectsToListBody,
  RemoveProspectsFromListBody,
  UpdateProspectContactBody,
  CreateSequenceBody,
  UpdateSequenceBody,
  EnrollInSequenceBody,
  ActOnEnrollmentBody,
  RecordMessageSignalBody,
  UpdateOutreachSettingsBody,
  SetDealFaultLineBody,
} from "@workspace/api-zod";
import { requireTenant } from "../middlewares/requireTenant";
import { getTenantAuth } from "../lib/getTenantAuth";
import { hunter, hunterForRequest, isMock } from "../threedeg/context";
import { parseMore } from "../threedeg/intent";
import { startSession, loadSession, runSession, annotateKnown, type SearchEvent } from "../threedeg/prospect";
import type { Lead } from "../threedeg/leads";
import { scoreLead, band, statusOf } from "../threedeg/score";
import { mailer } from "../threedeg/mailer";
import * as crm from "../threedeg/crm";
import { getFaultLines, setFaultLine } from "../threedeg/faultLines";

const router: IRouter = Router();

type Handler = (req: Request, res: Response) => Promise<unknown>;
/** Wrap a handler: JSON result, HttpError → status, anything else → 500 (logged). */
const h = (fn: Handler) => async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const out = await fn(req, res);
    if (!res.headersSent) {
      if (out === undefined) res.status(204).end();
      else res.json(out);
    }
  } catch (err) {
    const status = err instanceof crm.HttpError ? err.status : (err as { status?: number }).status === 401 ? 502 : 500;
    if (status >= 500) req.log.error({ err }, "3 Degrees request failed");
    if (!res.headersSent) res.status(status).json({ error: (err as Error).message });
    else res.end();
  }
};

function parse<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: { message: string; path: PropertyKey[] }[] } } }, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new crm.HttpError(400, i ? `${i.path.join(".") || "body"}: ${i.message}` : "Invalid request");
  }
  return r.data;
}

const tid = (req: Request) => getTenantAuth(req).tenantId;

// Serverless hosts have no background timer: when someone looks at outreach, send anything already due
// (at most every 20s per instance). A cron hitting /api/cron/outreach does the same on a schedule.
let lastTick = 0;
async function tickIfDue(tenantId: string) {
  if (Date.now() - lastTick < 20_000) return;
  lastTick = Date.now();
  await crm.tick({ tenantId }).catch(() => undefined);
}
const param = (req: Request, k: string) => String(req.params[k] ?? "");

// ───────── Account & overview ─────────

router.get("/3deg/account", requireTenant, h(async () => {
  const r = await hunter().account();
  const d = r.data ?? {};
  return { mock: isMock(), plan: d.plan_name ?? null, resetDate: d.reset_date ?? null, credits: d.requests?.credits ?? null };
}));

router.get("/3deg/overview", requireTenant, h(async (req) => crm.overview(tid(req))));

// ───────── Search (NDJSON stream) ─────────

function streamTo(res: Response) {
  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  let open = true;
  res.on("close", () => { open = false; });
  return (e: SearchEvent) => { if (open) res.write(`${JSON.stringify(e)}\n`); };
}

router.post("/3deg/search", requireTenant, h(async (req, res) => {
  const tenantId = tid(req);
  const query = String(req.body?.query ?? "").trim().slice(0, 500);
  if (!query) throw new crm.HttpError(400, "Type who you want to reach");
  const count = Math.min(Math.max(Number(req.body?.count) || 0, 0), 100);
  const dealId = typeof req.body?.dealId === "string" ? req.body.dealId : null;
  const more = req.body?.searchId ? parseMore(query) : null;
  const session = more ? await loadSession(tenantId, String(req.body.searchId)) : startSession(tenantId, query, dealId);
  if (!session) throw new crm.HttpError(404, "That search is no longer available. Run it again.");
  const emit = streamTo(res);
  await runSession(session, more?.count ?? (count || session.intent.peopleCount), hunterForRequest(), emit);
  res.end();
}));

router.post("/3deg/searches/:searchId/more", requireTenant, h(async (req, res) => {
  const session = await loadSession(tid(req), param(req, "searchId"));
  if (!session) throw new crm.HttpError(404, "That search is no longer available. Run it again.");
  const emit = streamTo(res);
  await runSession(session, Math.min(Number(req.body?.count) || 10, 100), hunterForRequest(), emit);
  res.end();
}));

router.get("/3deg/searches", requireTenant, h(async (req) => {
  const rows = await db.select().from(prospectSearchesTable).where(eq(prospectSearchesTable.tenantId, tid(req)))
    .orderBy(desc(prospectSearchesTable.updatedAt)).limit(50);
  return rows.map((s) => ({
    id: s.id, query: s.query, chips: s.chips, count: s.shown, creditsSpent: s.creditsSpent, dealId: s.dealId,
    createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
  }));
}));

router.get("/3deg/searches/:searchId", requireTenant, h(async (req) => {
  const [s] = await db.select().from(prospectSearchesTable)
    .where(and(eq(prospectSearchesTable.tenantId, tid(req)), eq(prospectSearchesTable.id, param(req, "searchId")))).limit(1);
  if (!s) throw new crm.HttpError(404, "Search not found");
  const cursor = s.cursor as { exhausted?: boolean; reserve?: unknown[] };
  // Stored results are a snapshot: refresh which of these people are now saved, and where.
  const leads = s.leads as unknown as Lead[];
  await annotateKnown(s.tenantId, leads);
  return {
    id: s.id, query: s.query, chips: s.chips, count: s.shown, creditsSpent: s.creditsSpent, dealId: s.dealId,
    createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
    intentKind: String((s.intent as { kind?: string }).kind ?? "discover"), hunterFilters: s.hunterFilters ?? null, leads,
    hasMore: !cursor.exhausted || (cursor.reserve?.length ?? 0) > 0,
  };
}));

router.post("/3deg/verify", requireTenant, h(async (req) => {
  const tenantId = tid(req);
  const body = parse(VerifyProspectEmailsBody, req.body);
  const emails = [...new Set(body.emails.map((e) => e.toLowerCase().trim()))].filter((e) => e.includes("@"));
  const client = hunterForRequest();
  const results: Record<string, unknown> = {};
  for (const email of emails) {
    try {
      const v = await client.emailVerifier(email);
      const verification = v.data ? { status: String(v.data.status), score: v.data.score ?? null } : null;
      // Keep the finder's evidence: use the caller's score, else the score we already hold for this contact.
      let prior = body.scores?.[email] ?? null;
      if (prior == null) {
        const [c] = await db.select({ confidence: prospectContactsTable.confidence }).from(prospectContactsTable)
          .where(and(eq(prospectContactsTable.tenantId, tenantId), eq(prospectContactsTable.email, email))).limit(1);
        prior = c?.confidence ?? null;
      }
      const confidence = scoreLead({ emailScore: prior, verification });
      results[email] = { verification, confidence, band: band(confidence), status: statusOf({ email, verification }) };
      if (verification) {
        await db.update(prospectContactsTable).set({ verification: verification.status, confidence, band: band(confidence) })
          .where(and(eq(prospectContactsTable.tenantId, tenantId), eq(prospectContactsTable.email, email)));
      }
    } catch (err) {
      results[email] = { error: (err as Error).message };
    }
  }
  return { results, creditsSpent: client.stats.credits };
}));

// ───────── Lists & contacts ─────────

router.get("/3deg/lists", requireTenant, h(async (req) => {
  const q = parse(ListProspectListsQueryParams, req.query);
  return crm.listLists(tid(req), q.dealId);
}));

router.post("/3deg/lists", requireTenant, h(async (req, res) => {
  const body = parse(CreateProspectListBody, req.body);
  res.status(201);
  return crm.createList(tid(req), body);
}));

router.get("/3deg/lists/:listId", requireTenant, h(async (req) => crm.getList(tid(req), param(req, "listId"))));
router.patch("/3deg/lists/:listId", requireTenant, h(async (req) => crm.updateList(tid(req), param(req, "listId"), parse(UpdateProspectListBody, req.body))));
router.delete("/3deg/lists/:listId", requireTenant, h(async (req) => { await crm.deleteList(tid(req), param(req, "listId")); }));

router.post("/3deg/lists/:listId/contacts", requireTenant, h(async (req) => {
  const body = parse(AddProspectsToListBody, req.body);
  return crm.addToList(tid(req), param(req, "listId"), body as Parameters<typeof crm.addToList>[2]);
}));

router.post("/3deg/lists/:listId/remove", requireTenant, h(async (req) => {
  const body = parse(RemoveProspectsFromListBody, req.body);
  await crm.removeFromList(tid(req), param(req, "listId"), body.contactIds);
}));

router.get("/3deg/contacts/:contactId", requireTenant, h(async (req) => crm.getContact(tid(req), param(req, "contactId"))));
router.patch("/3deg/contacts/:contactId", requireTenant, h(async (req) => crm.updateContact(tid(req), param(req, "contactId"), parse(UpdateProspectContactBody, req.body))));

// ───────── Sequences ─────────

router.get("/3deg/sequence-template", requireTenant, h(async () => crm.DEFAULT_STEPS));
router.get("/3deg/sequences", requireTenant, h(async (req) => crm.listSequences(tid(req))));
router.post("/3deg/sequences", requireTenant, h(async (req, res) => {
  const body = parse(CreateSequenceBody, req.body);
  res.status(201);
  return crm.createSequence(tid(req), body);
}));
router.get("/3deg/sequences/:sequenceId", requireTenant, h(async (req) => { await tickIfDue(tid(req)); return crm.getSequence(tid(req), param(req, "sequenceId")); }));
router.patch("/3deg/sequences/:sequenceId", requireTenant, h(async (req) => crm.updateSequence(tid(req), param(req, "sequenceId"), parse(UpdateSequenceBody, req.body))));
router.delete("/3deg/sequences/:sequenceId", requireTenant, h(async (req) => { await crm.deleteSequence(tid(req), param(req, "sequenceId")); }));

router.post("/3deg/sequences/:sequenceId/enroll", requireTenant, h(async (req) => {
  const tenantId = tid(req);
  const r = await crm.enroll(tenantId, param(req, "sequenceId"), parse(EnrollInSequenceBody, req.body));
  await crm.tick({ tenantId }); // step 1 with no delay goes out now
  return r;
}));

router.post("/3deg/enrollments/:enrollmentId/action", requireTenant, h(async (req) => {
  const body = parse(ActOnEnrollmentBody, req.body);
  return crm.enrollmentAction(tid(req), param(req, "enrollmentId"), body.action);
}));

// ───────── Activity & signals ─────────

router.get("/3deg/activity", requireTenant, h(async (req) => { await tickIfDue(tid(req)); return crm.activity(tid(req)); }));

router.post("/3deg/messages/:messageId/signal", requireTenant, h(async (req) => {
  const { type } = parse(RecordMessageSignalBody, req.body);
  // Opens, clicks and bounces come from real tracking — except in the simulated outbox, where they can be faked for testing.
  if (["opened", "clicked", "bounced"].includes(type) && !mailer.simulated) throw new crm.HttpError(400, "Opens, clicks and bounces are recorded automatically");
  const m = await crm.recordSignal(type, { tenantId: tid(req), messageId: param(req, "messageId") }, { manual: true });
  if (!m) throw new crm.HttpError(404, "Message not found");
}));

router.get("/3deg/settings", requireTenant, h(async (req) => crm.settingsView(await crm.getSettings(tid(req)))));
router.patch("/3deg/settings", requireTenant, h(async (req) => crm.settingsView(await crm.updateSettings(tid(req), parse(UpdateOutreachSettingsBody, req.body)))));

// ───────── Fault-Line Map ─────────

router.get("/deals/:dealId/fault-lines", requireTenant, h(async (req) => getFaultLines(tid(req), param(req, "dealId"))));
router.put("/deals/:dealId/fault-lines", requireTenant, h(async (req) => {
  const body = parse(SetDealFaultLineBody, req.body);
  return setFaultLine(tid(req), param(req, "dealId"), body as Parameters<typeof setFaultLine>[2]);
}));

export default router;
