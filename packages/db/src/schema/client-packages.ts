import {
  pgTable,
  uuid,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { clients } from "./clients";
import { servicePackages } from "./service-packages";
import { clientPackageStatusEnum } from "./enums";

/**
 * Registro de compra de un paquete por parte de un cliente.
 * Al crearse, el sistema auto-genera los client_package_sessions.
 */
export const clientPackages = pgTable("client_packages", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  packageId: uuid("package_id")
    .notNull()
    .references(() => servicePackages.id, { onDelete: "restrict" }),
  /** Precio real cobrado (puede diferir del paquete por negociación) */
  paidCents: integer("paid_cents").notNull().default(0),
  status: clientPackageStatusEnum("status").notNull().default("active"),
  purchasedAt: timestamp("purchased_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
