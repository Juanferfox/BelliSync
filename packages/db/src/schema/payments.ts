import { pgTable, uuid, varchar, timestamp, integer, text, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { orders } from "./orders";

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  gateway: varchar("gateway", { length: 30 }).notNull(),
  // Unique per-gateway reference (Wompi/MP transaction ID). Null for cash.
  // Partial unique index (when NOT NULL) prevents double-processing of the same webhook.
  gatewayRef: varchar("gateway_ref", { length: 200 }).unique(),
  amountCents: integer("amount_cents").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  metadata: jsonb("metadata"),
});
