import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  boolean,
  date,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";

/**
 * Plantilla de paquete / promoción.
 * Una promoción es un paquete con is_promotion=true y datos de marketing.
 */
export const servicePackages = pgTable("service_packages", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  /** Precio total del paquete en centavos. Se ingresa manualmente. */
  priceCents: integer("price_cents").notNull().default(0),
  /** Precio original (para mostrar tachado en promos) */
  originalPriceCents: integer("original_price_cents"),
  isPromotion: boolean("is_promotion").notNull().default(false),
  /** Ej: "PromoMadres", "Black Friday" */
  promoLabel: varchar("promo_label", { length: 100 }),
  promoStart: date("promo_start"),
  promoEnd: date("promo_end"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
