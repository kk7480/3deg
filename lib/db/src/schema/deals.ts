import {
  pgTable,
  text,
  timestamp,
  integer,
  doublePrecision,
  date,
  index,
} from "drizzle-orm/pg-core";

export const dealsTable = pgTable(
  "deals",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    name: text("name").notNull(),
    account: text("account").notNull(),
    phase: text("phase").notNull().default("initial_shock"),
    magnitude: doublePrecision("magnitude").notNull().default(0),
    valueCents: integer("value_cents").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    ownerId: text("owner_id").notNull(),
    epicenter: text("epicenter"),
    nextEventAt: timestamp("next_event_at", { withTimezone: true }),
    closeDate: date("close_date"),
    probability: integer("probability"),
    tags: text("tags").array().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    byTenant: index("deals_tenant_idx").on(t.tenantId),
    byPhase: index("deals_phase_idx").on(t.tenantId, t.phase),
    byOwner: index("deals_owner_idx").on(t.tenantId, t.ownerId),
  }),
);

export type Deal = typeof dealsTable.$inferSelect;
export type InsertDeal = typeof dealsTable.$inferInsert;
