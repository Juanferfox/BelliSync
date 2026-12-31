import { pgTable, uuid, varchar, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { tenants } from "./tenants";

/**
 * Configuración de la landing pública (catálogo) de cada negocio.
 *
 * 1:1 con `tenants`. Solo el dueño del negocio edita estos campos desde
 * Ajustes → Landing. La landing standalone los consume vía el endpoint
 * público `/api/public/landing/[slug]`, que NUNCA expone columnas internas
 * (costos, comisiones, clientes, finanzas).
 *
 * Los campos `*En` son la traducción al inglés para el toggle de idioma.
 * Si quedan vacíos, la landing hace fallback al español.
 */
export const tenantLanding = pgTable("tenant_landing", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),

  /** Si está apagado, la landing responde 404 (negocio no publicado). */
  enabled: boolean("enabled").notNull().default(false),

  // ── Hero ──────────────────────────────────────────────────────────────────
  heroTitle: varchar("hero_title", { length: 120 }),
  heroTitleEn: varchar("hero_title_en", { length: 120 }),
  heroSubtitle: varchar("hero_subtitle", { length: 240 }),
  heroSubtitleEn: varchar("hero_subtitle_en", { length: 240 }),
  /** Banner principal. Imagen subida por el dueño de VitalSync. */
  heroImageUrl: text("hero_image_url"),

  // ── Misión / Visión ─────────────────────────────────────────────────────────
  mission: text("mission"),
  missionEn: text("mission_en"),
  vision: text("vision"),
  visionEn: text("vision_en"),

  // ── Contacto ────────────────────────────────────────────────────────────────
  /** Número de WhatsApp en formato internacional sin "+" (ej: 573001234567). */
  whatsappNumber: varchar("whatsapp_number", { length: 20 }),
  /** Mensaje pre-rellenado al abrir WhatsApp. */
  whatsappMessage: varchar("whatsapp_message", { length: 280 }),
  whatsappMessageEn: varchar("whatsapp_message_en", { length: 280 }),
  contactEmail: varchar("contact_email", { length: 255 }),
  address: varchar("address", { length: 255 }),
  instagramUrl: text("instagram_url"),
  facebookUrl: text("facebook_url"),
  tiktokUrl: text("tiktok_url"),

  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
