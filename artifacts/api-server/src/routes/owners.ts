import { Router, type IRouter } from "express";
import { getTenantAuth } from "../lib/getTenantAuth";
import { db, ownersTable, dealsTable } from "@workspace/db";
import { and, eq, asc } from "drizzle-orm";
import { CreateOwnerBody } from "@workspace/api-zod";
import { requireTenant } from "../middlewares/requireTenant";
import { newId } from "../lib/ids";
import { serializeDeal } from "./tenant";

const router: IRouter = Router();

function serializeOwner(o: typeof ownersTable.$inferSelect) {
  return {
    id: o.id,
    name: o.name,
    email: o.email,
    avatarUrl: o.avatarUrl,
    title: o.title,
    createdAt: o.createdAt.toISOString(),
  };
}

router.get("/owners", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const rows = await db
    .select()
    .from(ownersTable)
    .where(eq(ownersTable.tenantId, tenantId))
    .orderBy(asc(ownersTable.name));
  res.json(rows.map(serializeOwner));
});

router.post("/owners", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const parsed = CreateOwnerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const v = parsed.data;
  const [row] = await db
    .insert(ownersTable)
    .values({
      id: newId("own"),
      tenantId,
      name: v.name,
      email: v.email,
      avatarUrl: v.avatarUrl,
      title: v.title,
    })
    .returning();
  res.status(201).json(serializeOwner(row!));
});

router.get("/owners/:ownerId/book", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const ownerId = req.params.ownerId as string;
  const ownerRow = await db
    .select()
    .from(ownersTable)
    .where(and(eq(ownersTable.tenantId, tenantId), eq(ownersTable.id, ownerId)))
    .limit(1);
  if (ownerRow.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const owner = ownerRow[0]!;

  const deals = await db
    .select()
    .from(dealsTable)
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.ownerId, ownerId)));

  const totalPipelineCents = deals
    .filter((d) => d.phase !== "closed_lost")
    .reduce((s, d) => s + (d.valueCents ?? 0), 0);
  const avgMagnitude =
    deals.length > 0 ? deals.reduce((s, d) => s + (d.magnitude ?? 0), 0) / deals.length : 0;

  const phaseMap = new Map<string, { count: number; valueCents: number }>();
  for (const d of deals) {
    const cur = phaseMap.get(d.phase) ?? { count: 0, valueCents: 0 };
    cur.count++;
    cur.valueCents += d.valueCents ?? 0;
    phaseMap.set(d.phase, cur);
  }

  res.json({
    owner: serializeOwner(owner),
    deals: deals.map((d) => serializeDeal(d, owner.name)),
    totalPipelineCents,
    avgMagnitude: Number(avgMagnitude.toFixed(2)),
    phaseBreakdown: Array.from(phaseMap.entries()).map(([phase, v]) => ({
      phase,
      count: v.count,
      valueCents: v.valueCents,
    })),
  });
});

export default router;
