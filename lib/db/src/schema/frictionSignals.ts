import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";

export const frictionSignalsTable = pgTable(
  "friction_signals",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    dealId: text("deal_id").notNull(),
    kind: text("kind").notNull(),
    severity: text("severity").notNull(),
    summary: text("summary").notNull(),
    detail: text("detail"),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byTenant: index("friction_tenant_idx").on(t.tenantId),
    byDeal: index("friction_deal_idx").on(t.tenantId, t.dealId),
    byActive: index("friction_active_idx").on(t.tenantId, t.resolvedAt),
  }),
);

export type FrictionSignal = typeof frictionSignalsTable.$inferSelect;
export type InsertFrictionSignal = typeof frictionSignalsTable.$inferInsert;
