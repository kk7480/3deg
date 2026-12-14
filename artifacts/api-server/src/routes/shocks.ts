import { Router, type IRouter } from "express";
import { getTenantAuth } from "../lib/getTenantAuth";
import { db, shocksTable, dealsTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import {
  CreateDealShockBody,
  ListRecentShocksQueryParams,
} from "@workspace/api-zod";
import { requireTenant } from "../middlewares/requireTenant";
import { newId } from "../lib/ids";
import { serializeShock } from "./tenant";

const router: IRouter = Router();

router.get("/deals/:dealId/shocks", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const rows = await db
    .select()
    .from(shocksTable)
    .where(and(eq(shocksTable.tenantId, tenantId), eq(shocksTable.dealId, dealId)))
    .orderBy(desc(shocksTable.occurredAt));
  res.json(rows.map(serializeShock));
});

router.post("/deals/:dealId/shocks", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const parsed = CreateDealShockBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const v = parsed.data;
  const dealCheck = await db
    .select({ id: dealsTable.id })
    .from(dealsTable)
    .where(and(eq(dealsTable.tenantId, tenantId), eq(dealsTable.id, dealId)))
    .limit(1);
  if (dealCheck.length === 0) {
    res.status(404).json({ error: "Deal not found" });
    return;
  }
  const [row] = await db
    .insert(shocksTable)
    .values({
      id: newId("shk"),
      tenantId,
      dealId,
      kind: v.kind,
      title: v.title,
      body: v.body,
      magnitude: v.magnitude,
      actorName: v.actorName,
      occurredAt: new Date(v.occurredAt),
    })
    .returning();
  res.status(201).json(serializeShock(row!));
});

router.get("/shocks/recent", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const parsed = ListRecentShocksQueryParams.safeParse(req.query);
  const limit = parsed.success && parsed.data.limit ? parsed.data.limit : 20;
  const rows = await db
    .select({
      shock: shocksTable,
      dealName: dealsTable.name,
      account: dealsTable.account,
    })
    .from(shocksTable)
    .innerJoin(dealsTable, eq(dealsTable.id, shocksTable.dealId))
    .where(eq(shocksTable.tenantId, tenantId))
    .orderBy(desc(shocksTable.occurredAt))
    .limit(limit);
  res.json(
    rows.map((r) => ({
      ...serializeShock(r.shock),
      dealName: r.dealName,
      account: r.account,
    })),
  );
});

export default router;
