import { pgTable, uuid, varchar, timestamp, integer, text } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { products } from "./products";
import { users } from "./users";

export const stockMovements = pgTable("stock_movements", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  qtyDelta: integer("qty_delta").notNull(),
  reason: varchar("reason", { length: 50 }).notNull(),
  /** Contexto del ingreso, ajuste, venta o devolución para el kardex. */
  note: text("note"),
  refType: varchar("ref_type", { length: 50 }),
  refId: uuid("ref_id"),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
