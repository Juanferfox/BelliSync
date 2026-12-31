import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Registro permanente de borrados de tenant. Sin FK a tenants (se elimina) ni RLS.
export const tenantDeletionLog = pgTable("tenant_deletion_log", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id").notNull(),
  tenantSlug: text("tenant_slug").notNull(),
  tenantName: text("tenant_name").notNull(),
  deletedByUserId: text("deleted_by_user_id"),
  deletedByEmail: text("deleted_by_email").notNull(),
  snapshot: jsonb("snapshot"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
});
