import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  date,
  integer,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  dob: date("dob"),
  tags: text("tags").array(),
  notes: text("notes"),
  documentId: varchar("document_id", { length: 50 }),
  address: text("address"),
  city: varchar("city", { length: 100 }),
  neighborhood: varchar("neighborhood", { length: 100 }),
  department: varchar("department", { length: 100 }),
  country: varchar("country", { length: 5 }).default("CO"),
  firstVisitAt: timestamp("first_visit_at", { withTimezone: true }),
  lastVisitAt: timestamp("last_visit_at", { withTimezone: true }),
  // Accumulated paid revenue in cents. Updated when orders close.
  lifetimeValueCents: integer("lifetime_value_cents").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
