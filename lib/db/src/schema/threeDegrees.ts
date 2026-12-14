// 3 Degrees — prospecting & outreach. Every table is tenant-scoped like the rest of Seismo.
import {
  pgTable,
  text,
  timestamp,
  integer,
  doublePrecision,
  boolean,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";

/** One row per person (email address) a tenant has saved. */
export const prospectContactsTable = pgTable(
  "prospect_contacts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    email: text("email").notNull(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    fullName: text("full_name"),
    title: text("title"),
    company: text("company"),
    domain: text("domain"),
    linkedinUrl: text("linkedin_url"),
    phone: text("phone"),
    location: text("location"),
    seniority: text("seniority"),
    department: text("department"),
    confidence: integer("confidence"),
    band: text("band"),
    verification: text("verification"),
    why: jsonb("why").$type<string[]>().notNull().default([]),
    sources: jsonb("sources").$type<{ domain?: string; uri?: string; lastSeen?: string }[]>().notNull().default([]),
    stage: text("stage").notNull().default("new"),
    stageManual: boolean("stage_manual").notNull().default(false),
    unsubscribed: boolean("unsubscribed").notNull().default(false),
    notes: text("notes").notNull().default(""),
    originSearchId: text("origin_search_id"),
    originQuery: text("origin_query"),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => ({
    byTenant: index("prospect_contacts_tenant_idx").on(t.tenantId),
    byEmail: uniqueIndex("prospect_contacts_tenant_email_uq").on(t.tenantId, t.email),
  }),
);

export const prospectListsTable = pgTable(
  "prospect_lists",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    query: text("query"),
    /** Optional link to a Seismo deal: stakeholders found for that account (Fault-Line Map). */
    dealId: text("deal_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => ({
    byTenant: index("prospect_lists_tenant_idx").on(t.tenantId),
    byDeal: index("prospect_lists_deal_idx").on(t.tenantId, t.dealId),
  }),
);

export const prospectListMembersTable = pgTable(
  "prospect_list_members",
  {
    tenantId: text("tenant_id").notNull(),
    listId: text("list_id").notNull(),
    contactId: text("contact_id").notNull(),
    searchId: text("search_id"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.listId, t.contactId] }),
    byTenant: index("prospect_list_members_tenant_idx").on(t.tenantId),
    byContact: index("prospect_list_members_contact_idx").on(t.tenantId, t.contactId),
  }),
);

/** A resumable search session ("give me 25 more" continues from `cursor`). */
export const prospectSearchesTable = pgTable(
  "prospect_searches",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    query: text("query").notNull(),
    intent: jsonb("intent").$type<Record<string, unknown>>().notNull(),
    chips: jsonb("chips").$type<{ key: string; label: string; value: string }[]>().notNull().default([]),
    hunterFilters: jsonb("hunter_filters").$type<Record<string, unknown> | null>(),
    leads: jsonb("leads").$type<Record<string, unknown>[]>().notNull().default([]),
    cursor: jsonb("cursor").$type<Record<string, unknown>>().notNull().default({}),
    shown: integer("shown").notNull().default(0),
    creditsSpent: doublePrecision("credits_spent").notNull().default(0),
    dealId: text("deal_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => ({ byTenant: index("prospect_searches_tenant_idx").on(t.tenantId, t.updatedAt) }),
);

export type SequenceStep = { id: string; delayDays: number; subject: string; body: string };

export const outreachSequencesTable = pgTable(
  "outreach_sequences",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    name: text("name").notNull(),
    status: text("status").notNull().default("active"),
    steps: jsonb("steps").$type<SequenceStep[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => ({ byTenant: index("outreach_sequences_tenant_idx").on(t.tenantId) }),
);

export const outreachEnrollmentsTable = pgTable(
  "outreach_enrollments",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    sequenceId: text("sequence_id").notNull(),
    contactId: text("contact_id").notNull(),
    listId: text("list_id"),
    currentStep: integer("current_step").notNull().default(0),
    status: text("status").notNull().default("active"),
    nextSendAt: timestamp("next_send_at", { withTimezone: true }),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => ({
    byTenant: index("outreach_enrollments_tenant_idx").on(t.tenantId),
    bySequence: index("outreach_enrollments_sequence_idx").on(t.tenantId, t.sequenceId),
    byContact: index("outreach_enrollments_contact_idx").on(t.tenantId, t.contactId),
    due: index("outreach_enrollments_due_idx").on(t.status, t.nextSendAt),
  }),
);

export const outreachMessagesTable = pgTable(
  "outreach_messages",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    trackingId: text("tracking_id").notNull(),
    enrollmentId: text("enrollment_id").notNull(),
    sequenceId: text("sequence_id").notNull(),
    contactId: text("contact_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    toEmail: text("to_email").notNull(),
    fromEmail: text("from_email"),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    status: text("status").notNull().default("sending"),
    error: text("error"),
    providerId: text("provider_id"),
    simulated: boolean("simulated").notNull().default(true),
    opens: integer("opens").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    clickedAt: timestamp("clicked_at", { withTimezone: true }),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    bouncedAt: timestamp("bounced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byTenant: index("outreach_messages_tenant_idx").on(t.tenantId, t.createdAt),
    byTracking: uniqueIndex("outreach_messages_tracking_uq").on(t.trackingId),
    byContact: index("outreach_messages_contact_idx").on(t.tenantId, t.contactId),
    bySequence: index("outreach_messages_sequence_idx").on(t.tenantId, t.sequenceId),
  }),
);

export const outreachEventsTable = pgTable(
  "outreach_events",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    type: text("type").notNull(),
    contactId: text("contact_id"),
    sequenceId: text("sequence_id"),
    messageId: text("message_id"),
    meta: jsonb("meta").$type<Record<string, unknown> | null>(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byTenant: index("outreach_events_tenant_idx").on(t.tenantId, t.at),
    byContact: index("outreach_events_contact_idx").on(t.tenantId, t.contactId),
  }),
);

export const outreachSettingsTable = pgTable("outreach_settings", {
  tenantId: text("tenant_id").primaryKey(),
  fromName: text("from_name").notNull().default(""),
  fromEmail: text("from_email").notNull().default(""),
  company: text("company").notNull().default(""),
  dailyLimit: integer("daily_limit").notNull().default(50),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

/** Shared cache of Hunter.io responses (public web data, keyed by request) — repeat lookups cost no credits. */
export const hunterCacheTable = pgTable("hunter_cache", {
  key: text("key").primaryKey(),
  result: jsonb("result").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ProspectContact = typeof prospectContactsTable.$inferSelect;
export type ProspectList = typeof prospectListsTable.$inferSelect;
export type ProspectSearch = typeof prospectSearchesTable.$inferSelect;
export type OutreachSequence = typeof outreachSequencesTable.$inferSelect;
export type OutreachEnrollment = typeof outreachEnrollmentsTable.$inferSelect;
export type OutreachMessage = typeof outreachMessagesTable.$inferSelect;
export type OutreachEvent = typeof outreachEventsTable.$inferSelect;

/** Fault-Line Map: per deal, which of our executives is matched to which of the prospect's (a 3 Degrees contact). */
export const dealFaultLinesTable = pgTable(
  "deal_fault_lines",
  {
    tenantId: text("tenant_id").notNull(),
    dealId: text("deal_id").notNull(),
    line: text("line").notNull(), // executive | financial | technical | champion
    ourOwnerId: text("our_owner_id"),
    theirContactId: text("their_contact_id"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.tenantId, t.dealId, t.line] }),
  }),
);
