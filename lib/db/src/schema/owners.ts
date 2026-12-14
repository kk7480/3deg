import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";

export const ownersTable = pgTable(
  "owners",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    name: text("name").notNull(),
    email: text("email"),
    avatarUrl: text("avatar_url"),
    title: text("title"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ byTenant: index("owners_tenant_idx").on(t.tenantId) }),
);

export type Owner = typeof ownersTable.$inferSelect;
export type InsertOwner = typeof ownersTable.$inferInsert;
