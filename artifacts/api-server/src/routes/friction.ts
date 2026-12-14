import { Router, type IRouter } from "express";
import { getTenantAuth } from "../lib/getTenantAuth";
import { db, frictionSignalsTable, dealsTable, ownersTable } from "@workspace/db";
import { and, eq, desc, isNull, inArray, sql } from "drizzle-orm";
import { CreateDealFrictionSignalBody } from "@workspace/api-zod";
import { requireTenant } from "../middlewares/requireTenant";
import { newId } from "../lib/ids";
import { serializeDeal } from "./tenant";

const router: IRouter = Router();

function serialize(f: typeof frictionSignalsTable.$inferSelect) {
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

router.get("/deals/:dealId/friction-signals", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const rows = await db
    .select()
    .from(frictionSignalsTable)
    .where(
      and(
        eq(frictionSignalsTable.tenantId, tenantId),
        eq(frictionSignalsTable.dealId, dealId),
      ),
    )
    .orderBy(desc(frictionSignalsTable.detectedAt));
  res.json(rows.map(serialize));
});

router.post("/deals/:dealId/friction-signals", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const parsed = CreateDealFrictionSignalBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const dealCheck = await db
    .select({ id: dealsTable.id })
    .from(dealsTable)
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId)))
    .limit(1);
  if (dealCheck.length === 0) {
    res.status(404).json({ error: "Deal not found" });
    return;
  }
  const v = parsed.data;
  const [row] = await db
    .insert(frictionSignalsTable)
    .values({
      id: newId("frc"),
      tenantId,
      dealId,
      kind: v.kind,
      severity: v.severity,
      summary: v.summary,
      detail: v.detail,
      detectedAt: v.detectedAt ? new Date(v.detectedAt) : new Date(),
    })
    .returning();
  res.status(201).json(serialize(row!));
});

router.get("/friction-radar", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const activeSignals = await db
    .select()
    .from(frictionSignalsTable)
    .where(
      and(
        eq(frictionSignalsTable.tenantId, tenantId),
        isNull(frictionSignalsTable.resolvedAt),
      ),
    );

  const itemMap = new Map<string, { kind: string; severity: string; count: number }>();
  for (const s of activeSignals) {
    const key = `${s.kind}|${s.severity}`;
    const cur = itemMap.get(key) ?? { kind: s.kind, severity: s.severity, count: 0 };
    cur.count++;
    itemMap.set(key, cur);
  }
  const items = Array.from(itemMap.values());

  const hotDealIds = Array.from(
    new Set(
      activeSignals
        .filter((s) => s.severity === "high" || s.severity === "critical")
        .map((s) => s.dealId),
    ),
  );

  let hotDeals: ReturnType<typeof serializeDeal>[] = [];
  if (hotDealIds.length > 0) {
    const rows = await db
      .select({ deal: dealsTable, ownerName: ownersTable.name })
      .from(dealsTable)
      .leftJoin(
        ownersTable,
        and(eq(ownersTable.id, dealsTable.ownerId), eq(ownersTable.tenantId, tenantId)),
      )
      .where(
        and(eq(dealsTable.tenantId, tenantId), inArray(dealsTable.id, hotDealIds)),
      );
    hotDeals = rows.map((r) => serializeDeal(r.deal, r.ownerName));
  }

  res.json({
    totalActive: activeSignals.length,
    items,
    hotDeals,
  });
});

export default router;
