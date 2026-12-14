import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";

export const actionItemsTable = pgTable(
  "action_items",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    dealId: text("deal_id").notNull(),
    title: text("title").notNull(),
    notes: text("notes"),
    status: text("status").notNull().default("open"),
    ownerId: text("owner_id"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byTenant: index("action_items_tenant_idx").on(t.tenantId),
    byDeal: index("action_items_deal_idx").on(t.tenantId, t.dealId),
  }),
);

export type ActionItem = typeof actionItemsTable.$inferSelect;
export type InsertActionItem = typeof actionItemsTable.$inferInsert;
