import { pgTable, uuid, varchar, text, timestamp, decimal } from "drizzle-orm/pg-core";
import { tenants } from "./tenants";

export const tenantBranding = pgTable("tenant_branding", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  logoUrl: text("logo_url"),
  logoDarkUrl: text("logo_dark_url"),
  faviconUrl: text("favicon_url"),
  primaryHsl: varchar("primary_hsl", { length: 20 }).default("220 90% 56%"),
  secondaryHsl: varchar("secondary_hsl", { length: 20 }).default("0 0% 96.1%"),
  accentHsl: varchar("accent_hsl", { length: 20 }),
  backgroundHsl: varchar("background_hsl", { length: 20 }),
  fontFamily: varchar("font_family", { length: 255 }),
  radiusRem: decimal("radius_rem", { precision: 4, scale: 2 }).default("0.50"),
  appName: varchar("app_name", { length: 255 }),
  customCss: text("custom_css"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
