-- ───────────────────────────────────────────────────────────────────────────
-- Landing pública / catálogo (VitalSync → LandingPageGioSpa)
-- ───────────────────────────────────────────────────────────────────────────
-- Migración idempotente. Puedes aplicarla directamente:
--   psql "$DATABASE_URL" -f packages/db/manual-migrations/0020_landing_catalog.sql
-- O regenerarla con Drizzle a partir del schema actualizado:
--   pnpm db:generate && pnpm db:migrate
-- (ambos caminos llegan al mismo estado; este SQL usa IF NOT EXISTS para ser seguro)

-- Switch e imagen por servicio
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "published_on_landing" boolean NOT NULL DEFAULT false;
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "landing_image_url" text;
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "landing_sort_order" integer NOT NULL DEFAULT 0;

-- Productos destacados ("más vendidos") + imagen
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "featured_on_landing" boolean NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "landing_image_url" text;

-- Configuración de la landing por negocio (misión/visión/hero/contacto, ES + EN)
CREATE TABLE IF NOT EXISTS "tenant_landing" (
  "tenant_id" uuid PRIMARY KEY REFERENCES "tenants"("id") ON DELETE CASCADE,
  "enabled" boolean NOT NULL DEFAULT false,
  "hero_title" varchar(120),
  "hero_title_en" varchar(120),
  "hero_subtitle" varchar(240),
  "hero_subtitle_en" varchar(240),
  "hero_image_url" text,
  "mission" text,
  "mission_en" text,
  "vision" text,
  "vision_en" text,
  "whatsapp_number" varchar(20),
  "whatsapp_message" varchar(280),
  "whatsapp_message_en" varchar(280),
  "contact_email" varchar(255),
  "address" varchar(255),
  "instagram_url" text,
  "facebook_url" text,
  "tiktok_url" text,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- Índice para resolver rápido los servicios publicados de un negocio
CREATE INDEX IF NOT EXISTS "services_published_landing_idx"
  ON "services" ("tenant_id", "published_on_landing")
  WHERE "published_on_landing" = true;
