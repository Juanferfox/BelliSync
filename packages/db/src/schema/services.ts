import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  boolean,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { serviceCategories } from "./service-categories";

export const services = pgTable("services", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").references(() => serviceCategories.id, {
    onDelete: "set null",
  }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  durationMinutes: integer("duration_minutes").notNull(),
  priceCents: integer("price_cents").notNull().default(0),
  /** Costo interno del servicio (insumos, materiales, etc.) en pesos COP */
  costCents: integer("cost_cents").notNull().default(0),
  color: varchar("color", { length: 7 }),
  bufferBeforeMinutes: integer("buffer_before_minutes").notNull().default(0),
  bufferAfterMinutes: integer("buffer_after_minutes").notNull().default(0),
  commissionPercent: integer("commission_percent").notNull().default(0),
  /** Número de sesiones por defecto cuando se vende este servicio individualmente */
  sessions: integer("sessions").notNull().default(1),
  isActive: boolean("is_active").notNull().default(true),
  /** Switch del catálogo público: si el servicio aparece en la landing. */
  publishedOnLanding: boolean("published_on_landing").notNull().default(false),
  /** Imagen del servicio para la landing (la sube el dueño de VitalSync). */
  landingImageUrl: text("landing_image_url"),
  /** Orden manual dentro del catálogo de la landing (menor primero). */
  landingSortOrder: integer("landing_sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
