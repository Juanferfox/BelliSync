import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { tenants } from "./tenants";

/**
 * Conexión a Google Drive del tenant (OAuth). Se usa para guardar los PDFs de
 * formularios firmados en el Drive del propio negocio — VitalSync nunca
 * almacena el contenido de esos formularios. Tokens cifrados en reposo.
 */
export const tenantGoogleSettings = pgTable("tenant_google_settings", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  // Identidad de la cuenta conectada (informativa, para mostrar en el panel).
  googleEmail: text("google_email"),
  // Tokens OAuth (cifrados con lib/crypto).
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  // Cuándo expira el access_token (suele ser ~1h). Si pasó, refrescamos.
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  // Carpeta raíz en el Drive del tenant donde se guardan todos los archivos.
  rootFolderId: text("root_folder_id"),
  connectedAt: timestamp("connected_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
