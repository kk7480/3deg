import { pgTable, text, timestamp, primaryKey } from "drizzle-orm/pg-core";

export const usersTable = pgTable(
  "users",
  {
    tenantId: text("tenant_id").notNull(),
    userId: text("user_id").notNull(),
    email: text("email"),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.tenantId, t.userId] }) }),
);

export type User = typeof usersTable.$inferSelect;
