import { pgTable, uuid, varchar, integer, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { staff } from "./staff";
import { commissionPeriods } from "./commission-periods";

export const commissions = pgTable("commissions", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "cascade" }),
  sourceType: varchar("source_type", { length: 20 }).notNull(),
  sourceId: uuid("source_id").notNull(),
  amountCents: integer("amount_cents").notNull(),
  periodId: uuid("period_id").references(() => commissionPeriods.id, {
    onDelete: "set null",
  }),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
