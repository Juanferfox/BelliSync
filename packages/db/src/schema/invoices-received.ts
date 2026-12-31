import { pgTable, uuid, varchar, text, timestamp, integer, date } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { suppliers } from "./suppliers";

export const invoicesReceived = pgTable("invoices_received", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  supplierId: uuid("supplier_id").references(() => suppliers.id, {
    onDelete: "set null",
  }),
  cufe: varchar("cufe", { length: 96 }),
  prefix: varchar("prefix", { length: 10 }),
  number: varchar("number", { length: 20 }).notNull(),
  issueDate: date("issue_date").notNull(),
  dueDate: date("due_date"),
  subtotalCents: integer("subtotal_cents").notNull(),
  taxCents: integer("tax_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("COP"),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  pdfUrl: text("pdf_url"),
  source: varchar("source", { length: 20 }).notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
