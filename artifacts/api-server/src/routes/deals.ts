import { Router, type IRouter } from "express";
import { getTenantAuth } from "../lib/getTenantAuth";
import {
  db,
  dealsTable,
  ownersTable,
  shocksTable,
  actionItemsTable,
  frictionSignalsTable,
} from "@workspace/db";
import { and, eq, desc, asc, ilike, or, isNull } from "drizzle-orm";
import {
  CreateDealBody,
  ListDealsQueryParams,
  UpdateDealBody,
} from "@workspace/api-zod";
import { requireTenant } from "../middlewares/requireTenant";
import { newId } from "../lib/ids";
import { serializeDeal, serializeShock } from "./tenant";

const router: IRouter = Router();

function serializeActionItem(a: typeof actionItemsTable.$inferSelect, ownerName?: string | null) {
  return {
    id: a.id,
    dealId: a.dealId,
    title: a.title,
    notes: a.notes,
    status: a.status,
    ownerId: a.ownerId,
    ownerName: ownerName ?? null,
    dueAt: a.dueAt?.toISOString() ?? null,
    createdAt: a.createdAt.toISOString(),
  };
}

function serializeFriction(f: typeof frictionSignalsTable.$inferSelect) {
  return {
    id: f.id,
    dealId: f.dealId,
    kind: f.kind,
    severity: f.severity,
    summary: f.summary,
    detail: f.detail,
    detectedAt: f.detectedAt.toISOString(),
    resolvedAt: f.resolvedAt?.toISOString() ?? null,
    createdAt: f.createdAt.toISOString(),
  };
}

router.get("/deals", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const parsed = ListDealsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query" });
    return;
  }
  const { phase, ownerId, search } = parsed.data;

  const conds = [eq(dealsTable.tenantId, tenantId)];
  if (phase) conds.push(eq(dealsTable.phase, phase));
  if (ownerId) conds.push(eq(dealsTable.ownerId, ownerId));
  if (search) {
    const like = `%${search}%`;
    const o = or(ilike(dealsTable.name, like), ilike(dealsTable.account, like));
    if (o) conds.push(o);
  }

  const rows = await db
    .select({ deal: dealsTable, ownerName: ownersTable.name })
    .from(dealsTable)
    .leftJoin(
      ownersTable,
      and(eq(ownersTable.id, dealsTable.ownerId), eq(ownersTable.tenantId, tenantId)),
    )
    .where(and(...conds))
    .orderBy(desc(dealsTable.updatedAt));

  res.json(rows.map((r) => serializeDeal(r.deal, r.ownerName)));
});

router.post("/deals", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const parsed = CreateDealBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body", details: parsed.error.flatten() });
    return;
  }
  const id = newId("deal");
  const v = parsed.data;
  const ownerCheck = await db
    .select({ id: ownersTable.id })
    .from(ownersTable)
    .where(and(eq(ownersTable.tenantId, tenantId), eq(ownersTable.id, v.ownerId)))
    .limit(1);
  if (ownerCheck.length === 0) {
    res.status(400).json({ error: "Invalid ownerId" });
    return;
  }
  const [row] = await db
    .insert(dealsTable)
    .values({
      id,
      tenantId,
      name: v.name,
      account: v.account,
      ownerId: v.ownerId,
      phase: v.phase ?? "initial_shock",
      magnitude: v.magnitude ?? 0,
      valueCents: v.valueCents,
      currency: v.currency ?? "USD",
      epicenter: v.epicenter,
      closeDate: v.closeDate ? v.closeDate.toISOString().slice(0, 10) : null,
      probability: v.probability,
      tags: v.tags ?? [],
    })
    .returning();
  res.status(201).json(serializeDeal(row!));
});

router.get("/deals/:dealId", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const dealRow = await db
    .select({ deal: dealsTable, ownerName: ownersTable.name })
    .from(dealsTable)
    .leftJoin(
      ownersTable,
      and(eq(ownersTable.id, dealsTable.ownerId), eq(ownersTable.tenantId, tenantId)),
    )
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId)))
    .limit(1);
  if (dealRow.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const { deal, ownerName } = dealRow[0]!;

  const [shocks, actions, friction] = await Promise.all([
    db
      .select()
      .from(shocksTable)
      .where(and(eq(shocksTable.tenantId, tenantId), eq(shocksTable.dealId, dealId)))
      .orderBy(desc(shocksTable.occurredAt)),
    db
      .select({ a: actionItemsTable, ownerName: ownersTable.name })
      .from(actionItemsTable)
      .leftJoin(
        ownersTable,
        and(eq(ownersTable.id, actionItemsTable.ownerId), eq(ownersTable.tenantId, tenantId)),
      )
      .where(and(eq(actionItemsTable.tenantId, tenantId), eq(actionItemsTable.dealId, dealId)))
      .orderBy(asc(actionItemsTable.createdAt)),
    db
      .select()
      .from(frictionSignalsTable)
      .where(
        and(eq(frictionSignalsTable.tenantId, tenantId), eq(frictionSignalsTable.dealId, dealId)),
      )
      .orderBy(desc(frictionSignalsTable.detectedAt)),
  ]);

  res.json({
    ...serializeDeal(deal, ownerName),
    shocks: shocks.map(serializeShock),
    actionItems: actions.map((r) => serializeActionItem(r.a, r.ownerName)),
    frictionSignals: friction.map(serializeFriction),
  });
});

router.patch("/deals/:dealId", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const parsed = UpdateDealBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const v = parsed.data;
  const patch: Partial<typeof dealsTable.$inferInsert> = {};
  if (v.name !== undefined) patch.name = v.name;
  if (v.account !== undefined) patch.account = v.account;
  if (v.ownerId !== undefined) patch.ownerId = v.ownerId;
  if (v.phase !== undefined) patch.phase = v.phase;
  if (v.magnitude !== undefined) patch.magnitude = v.magnitude;
  if (v.valueCents !== undefined) patch.valueCents = v.valueCents;
  if (v.currency !== undefined) patch.currency = v.currency;
  if (v.epicenter !== undefined) patch.epicenter = v.epicenter;
  if (v.nextEventAt !== undefined) patch.nextEventAt = new Date(v.nextEventAt);
  if (v.closeDate !== undefined) patch.closeDate = v.closeDate ? v.closeDate.toISOString().slice(0, 10) : null;
  if (v.probability !== undefined) patch.probability = v.probability;
  if (v.tags !== undefined) patch.tags = v.tags;

  const [row] = await db
    .update(dealsTable)
    .set(patch)
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId)))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(serializeDeal(row));
});

router.delete("/deals/:dealId", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const result = await db
    .delete(dealsTable)
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId)))
    .returning({ id: dealsTable.id });
  if (result.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.status(204).send();
});

router.get("/deals/:dealId/timeline", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const deal = await db
    .select()
    .from(dealsTable)
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId)))
    .limit(1);
  if (deal.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const shocks = await db
    .select()
    .from(shocksTable)
    .where(and(eq(shocksTable.tenantId, tenantId), eq(shocksTable.dealId, dealId)))
    .orderBy(asc(shocksTable.occurredAt));

  const PHASE_ORDER = [
    "initial_shock",
    "locked_plate",
    "s_wave",
    "silent_crisis",
    "main_event",
    "closed_won",
    "closed_lost",
  ];
  const current = deal[0]!.phase;
  const currentIdx = PHASE_ORDER.indexOf(current);
  const reached = currentIdx >= 0 ? PHASE_ORDER.slice(0, currentIdx + 1) : [current];

  // Distribute shocks evenly across reached phases as a simple synthetic timeline.
  const start = deal[0]!.createdAt;
  const now = new Date();
  const span = Math.max(now.getTime() - start.getTime(), 1);
  const phases = reached.map((phase, i) => {
    const enteredAt = new Date(start.getTime() + (span * i) / reached.length);
    const exitedAt =
      i < reached.length - 1
        ? new Date(start.getTime() + (span * (i + 1)) / reached.length)
        : null;
    const phaseShocks = shocks.filter((s) => {
      const t = s.occurredAt.getTime();
      return (
        t >= enteredAt.getTime() && (exitedAt === null || t < exitedAt.getTime())
      );
    });
    const peakMagnitude = phaseShocks.reduce((m, s) => Math.max(m, s.magnitude ?? 0), 0);
    return {
      phase,
      enteredAt: enteredAt.toISOString(),
      exitedAt: exitedAt?.toISOString() ?? null,
      shockCount: phaseShocks.length,
      peakMagnitude,
    };
  });

  res.json({ dealId, currentPhase: current, phases });
});

export default router;
