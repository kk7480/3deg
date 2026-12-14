import { Router, type IRouter } from "express";
import { getTenantAuth } from "../lib/getTenantAuth";
import { db, tenantsTable, dealsTable, shocksTable, frictionSignalsTable } from "@workspace/db";
import { and, eq, desc, sql, isNull } from "drizzle-orm";
import { requireTenant } from "../middlewares/requireTenant";

const router: IRouter = Router();

router.get("/tenant/me", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const rows = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)).limit(1);
  const t = rows[0];
  if (!t) {
    res.status(404).json({ error: "Tenant not found" });
    return;
  }
  res.json({
    id: t.id,
    name: t.name,
    slug: t.slug,
    createdAt: t.createdAt.toISOString(),
  });
});

router.get("/tenant/rollup", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);

  const deals = await db.select().from(dealsTable).where(eq(dealsTable.tenantId, tenantId));

  const totalDeals = deals.length;
  const totalPipelineCents = deals
    .filter((d) => d.phase !== "closed_lost")
    .reduce((sum, d) => sum + (d.valueCents ?? 0), 0);
  const avgMagnitude =
    totalDeals > 0
      ? deals.reduce((s, d) => s + (d.magnitude ?? 0), 0) / totalDeals
      : 0;

  const phaseMap = new Map<string, { count: number; valueCents: number }>();
  for (const d of deals) {
    const cur = phaseMap.get(d.phase) ?? { count: 0, valueCents: 0 };
    cur.count++;
    cur.valueCents += d.valueCents ?? 0;
    phaseMap.set(d.phase, cur);
  }
  const phaseBreakdown = Array.from(phaseMap.entries()).map(([phase, v]) => ({
    phase,
    count: v.count,
    valueCents: v.valueCents,
  }));

  const topDeals = [...deals]
    .sort((a, b) => (b.valueCents ?? 0) - (a.valueCents ?? 0))
    .slice(0, 5)
    .map((d) => serializeDeal(d));

  const recentShocksRows = await db
    .select({
      shock: shocksTable,
      dealName: dealsTable.name,
      account: dealsTable.account,
    })
    .from(shocksTable)
    .innerJoin(dealsTable, eq(dealsTable.id, shocksTable.dealId))
    .where(eq(shocksTable.tenantId, tenantId))
    .orderBy(desc(shocksTable.occurredAt))
    .limit(10);

  const recentShocks = recentShocksRows.map((r) => ({
    ...serializeShock(r.shock),
    dealName: r.dealName,
    account: r.account,
  }));

  const [{ count: activeFrictionCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(frictionSignalsTable)
    .where(
      and(
        eq(frictionSignalsTable.tenantId, tenantId),
        isNull(frictionSignalsTable.resolvedAt),
      ),
    );

  res.json({
    totalDeals,
    totalPipelineCents,
    avgMagnitude: Number(avgMagnitude.toFixed(2)),
    phaseBreakdown,
    topDeals,
    recentShocks,
    activeFrictionCount: activeFrictionCount ?? 0,
  });
});

export function serializeDeal(d: typeof dealsTable.$inferSelect, ownerName?: string | null) {
  return {
    id: d.id,
    name: d.name,
    account: d.account,
    phase: d.phase,
    magnitude: d.magnitude,
    valueCents: d.valueCents,
    currency: d.currency,
    ownerId: d.ownerId,
    ownerName: ownerName ?? null,
    epicenter: d.epicenter,
    nextEventAt: d.nextEventAt?.toISOString() ?? null,
    closeDate: d.closeDate,
    probability: d.probability,
    tags: d.tags ?? [],
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export function serializeShock(s: typeof shocksTable.$inferSelect) {
  return {
    id: s.id,
    dealId: s.dealId,
    kind: s.kind,
    title: s.title,
    body: s.body,
    magnitude: s.magnitude,
    actorName: s.actorName,
    occurredAt: s.occurredAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
  };
}

export default router;
