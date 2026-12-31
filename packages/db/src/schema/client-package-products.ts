import { pgTable, uuid, integer, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { clientPackages } from "./client-packages";
import { products } from "./products";

/**
 * Productos ad-hoc agregados a un paquete de cliente.
 * Permiten registrar artículos que el cliente lleva y paga progresivamente
 * durante las sesiones del tratamiento.
 */
export const clientPackageProducts = pgTable("client_package_products", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  clientPackageId: uuid("client_package_id")
    .notNull()
    .references(() => clientPackages.id, { onDelete: "cascade" }),
  /** FK al catálogo; puede quedar null si el producto es eliminado */
  productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
  /** Nombre snapshot al momento de agregar */
  name: text("name").notNull(),
  qty: integer("qty").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull().default(0),
  /** Null = pendiente de pago */
  paidAt: timestamp("paid_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
