import { Router, type IRouter } from "express";
import { getTenantAuth } from "../lib/getTenantAuth";
import { db, actionItemsTable, ownersTable, dealsTable } from "@workspace/db";
import { and, eq, asc } from "drizzle-orm";
import {
  CreateDealActionItemBody,
  UpdateActionItemBody,
} from "@workspace/api-zod";
import { requireTenant } from "../middlewares/requireTenant";
import { newId } from "../lib/ids";

const router: IRouter = Router();

function serialize(a: typeof actionItemsTable.$inferSelect, ownerName?: string | null) {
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

router.get("/deals/:dealId/action-items", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const rows = await db
    .select({ a: actionItemsTable, ownerName: ownersTable.name })
    .from(actionItemsTable)
    .leftJoin(
      ownersTable,
      and(eq(ownersTable.id, actionItemsTable.ownerId), eq(ownersTable.tenantId, tenantId)),
    )
    .where(and(eq(actionItemsTable.tenantId, tenantId), eq(actionItemsTable.dealId, dealId)))
    .orderBy(asc(actionItemsTable.createdAt));
  res.json(rows.map((r) => serialize(r.a, r.ownerName)));
});

router.post("/deals/:dealId/action-items", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const dealId = req.params.dealId as string;
  const parsed = CreateDealActionItemBody.safeParse(req.body);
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
  if (v.ownerId) {
    const ownerCheck = await db
      .select({ id: ownersTable.id })
      .from(ownersTable)
      .where(and(eq(ownersTable.tenantId, tenantId), eq(ownersTable.id, v.ownerId)))
      .limit(1);
    if (ownerCheck.length === 0) {
      res.status(400).json({ error: "Invalid ownerId" });
      return;
    }
  }
  const [row] = await db
    .insert(actionItemsTable)
    .values({
      id: newId("act"),
      tenantId,
      dealId,
      title: v.title,
      notes: v.notes,
      status: v.status ?? "open",
      ownerId: v.ownerId,
      dueAt: v.dueAt ? new Date(v.dueAt) : undefined,
    })
    .returning();
  res.status(201).json(serialize(row!));
});

router.patch("/action-items/:actionId", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const actionId = req.params.actionId as string;
  const parsed = UpdateActionItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const v = parsed.data;
  if (v.ownerId) {
    const ownerCheck = await db
      .select({ id: ownersTable.id })
      .from(ownersTable)
      .where(and(eq(ownersTable.tenantId, tenantId), eq(ownersTable.id, v.ownerId)))
      .limit(1);
    if (ownerCheck.length === 0) {
      res.status(400).json({ error: "Invalid ownerId" });
      return;
    }
  }
  const patch: Partial<typeof actionItemsTable.$inferInsert> = {};
  if (v.title !== undefined) patch.title = v.title;
  if (v.notes !== undefined) patch.notes = v.notes;
  if (v.status !== undefined) patch.status = v.status;
  if (v.ownerId !== undefined) patch.ownerId = v.ownerId;
  if (v.dueAt !== undefined) patch.dueAt = new Date(v.dueAt);

  const [row] = await db
    .update(actionItemsTable)
    .set(patch)
    .where(
      and(eq(actionItemsTable.tenantId, tenantId), eq(actionItemsTable.id, actionId)),
    )
    .returning();
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(serialize(row));
});

router.delete("/action-items/:actionId", requireTenant, async (req, res) => {
  const { tenantId } = getTenantAuth(req);
  const actionId = req.params.actionId as string;
  const result = await db
    .delete(actionItemsTable)
    .where(
      and(eq(actionItemsTable.tenantId, tenantId), eq(actionItemsTable.id, actionId)),
    )
    .returning({ id: actionItemsTable.id });
  if (result.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.status(204).send();
});

export default router;
