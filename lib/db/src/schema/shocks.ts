import {
  pgTable,
  text,
  timestamp,
  doublePrecision,
  index,
} from "drizzle-orm/pg-core";

export const shocksTable = pgTable(
  "shocks",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    dealId: text("deal_id").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    magnitude: doublePrecision("magnitude").notNull().default(0),
    actorName: text("actor_name"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byTenant: index("shocks_tenant_idx").on(t.tenantId),
    byDeal: index("shocks_deal_idx").on(t.tenantId, t.dealId),
    byTime: index("shocks_time_idx").on(t.tenantId, t.occurredAt),
  }),
);

export type Shock = typeof shocksTable.$inferSelect;
export type InsertShock = typeof shocksTable.$inferInsert;
