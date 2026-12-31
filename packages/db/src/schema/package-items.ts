import {
  pgTable,
  uuid,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { servicePackages } from "./service-packages";
import { services } from "./services";
import { products } from "./products";

/**
 * Ítem dentro de un paquete: puede ser un servicio (con N sesiones)
 * o un producto (con cantidad).
 * Exactamente uno de service_id / product_id debe estar definido.
 */
export const packageItems = pgTable("package_items", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  packageId: uuid("package_id")
    .notNull()
    .references(() => servicePackages.id, { onDelete: "cascade" }),
  /** Servicio incluido (null si es producto) */
  serviceId: uuid("service_id").references(() => services.id, {
    onDelete: "set null",
  }),
  /** Producto incluido (null si es servicio) */
  productId: uuid("product_id").references(() => products.id, {
    onDelete: "set null",
  }),
  /**
   * Para servicios: número de sesiones incluidas (default 1).
   * Para productos: cantidad de unidades.
   */
  sessions: integer("sessions").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
