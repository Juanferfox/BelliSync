import {
  pgTable,
  uuid,
  integer,
  varchar,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { clientPackages } from "./client-packages";
import { users } from "./users";

/**
 * Abonos (pagos parciales) de un paquete de cliente.
 *
 * Los tratamientos multi-sesión no se pagan de contado: el cliente abona a
 * medida que asiste. Cada fila es un abono. El total acordado vive en
 * `client_packages.paid_cents`; lo abonado = SUMA de estos montos; el saldo =
 * total − abonado.
 */
export const packagePayments = pgTable("package_payments", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  clientPackageId: uuid("client_package_id")
    .notNull()
    .references(() => clientPackages.id, { onDelete: "cascade" }),
  /** Monto del abono en la unidad mínima de la moneda del tenant. */
  amountCents: integer("amount_cents").notNull(),
  /** Método de pago: cash | transfer | card (igual que el POS). */
  method: varchar("method", { length: 30 }).notNull().default("cash"),
  /** Fecha del abono (permite registrar abonos con fecha pasada). */
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  notes: text("notes"),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
