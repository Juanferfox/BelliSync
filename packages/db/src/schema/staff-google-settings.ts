import { pgTable, uuid, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { tenants } from "./tenants";
import { staff } from "./staff";

/**
 * Conexión a Google Calendar POR PROFESIONAL (OAuth). Cada miembro del staff
 * puede conectar su propia cuenta de Google para recibir sus citas en su
 * calendario personal. Sincronización unidireccional VitalSync → Google.
 * Tokens cifrados en reposo (lib/crypto), mismo patrón que
 * tenant_google_settings (Drive).
 */
export const staffGoogleSettings = pgTable("staff_google_settings", {
  staffId: uuid("staff_id")
    .primaryKey()
    .references(() => staff.id, { onDelete: "cascade" }),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  // Identidad de la cuenta conectada (informativa, para mostrar en el panel).
  googleEmail: text("google_email"),
  // Tokens OAuth (cifrados con lib/crypto).
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  // Cuándo expira el access_token (~1h). Si pasó, se refresca.
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  // Calendario destino. "primary" = calendario principal de la cuenta.
  calendarId: text("calendar_id").notNull().default("primary"),
  // Permite pausar la sincronización sin desconectar la cuenta.
  syncEnabled: boolean("sync_enabled").notNull().default(true),
  connectedAt: timestamp("connected_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
