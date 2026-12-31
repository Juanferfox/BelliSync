import { pgTable, uuid, boolean, text, timestamp, decimal } from "drizzle-orm/pg-core";
import { tenants } from "./tenants";

/**
 * Configuración de pagos online del tenant (modelo marketplace).
 * Cada negocio conecta SU propia cuenta de Mercado Pago vía OAuth; los tokens
 * se guardan cifrados. VitalSync cobra un `marketplace_fee` por transacción.
 */
export const tenantPaymentSettings = pgTable("tenant_payment_settings", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  onlinePaymentsEnabled: boolean("online_payments_enabled").notNull().default(false),
  // Conexión Mercado Pago del tenant (OAuth). Tokens cifrados en reposo.
  mpUserId: text("mp_user_id"),
  mpAccessToken: text("mp_access_token"),
  mpRefreshToken: text("mp_refresh_token"),
  mpPublicKey: text("mp_public_key"),
  mpConnectedAt: timestamp("mp_connected_at", { withTimezone: true }),
  // Comisión de VitalSync por transacción (porcentaje).
  marketplaceFeePercent: decimal("marketplace_fee_percent", { precision: 5, scale: 2 })
    .notNull()
    .default("3.00"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
