import {
  pgTable,
  uuid,
  integer,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { clientPackages } from "./client-packages";
import { packageItems } from "./package-items";
import { bookings } from "./bookings";
import { packageSessionStatusEnum } from "./enums";

/**
 * Trazabilidad sesión a sesión de un paquete de cliente.
 * Se generan automáticamente al asignar el paquete:
 *   - Por cada package_item con sessions=N → N filas (session_number 1..N).
 * booking_id se vincula cuando se agenda la sesión.
 */
export const clientPackageSessions = pgTable("client_package_sessions", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  clientPackageId: uuid("client_package_id")
    .notNull()
    .references(() => clientPackages.id, { onDelete: "cascade" }),
  packageItemId: uuid("package_item_id")
    .notNull()
    .references(() => packageItems.id, { onDelete: "cascade" }),
  /** Número de sesión dentro del ítem (1 a N) */
  sessionNumber: integer("session_number").notNull(),
  status: packageSessionStatusEnum("status").notNull().default("pending"),
  /** Cita vinculada a esta sesión (null si aún no se ha agendado) */
  bookingId: uuid("booking_id").references(() => bookings.id, {
    onDelete: "set null",
  }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
