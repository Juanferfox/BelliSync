-- ───────────────────────────────────────────────────────────────────────────
-- Historias clínicas — formularios v2 (secciones, tablas, fotos antes/después)
-- ───────────────────────────────────────────────────────────────────────────
-- Convierte `client_forms` en un documento vivo: se guarda como borrador, se
-- edita sesión a sesión y se firma/cierra al final. `form_templates` gana un
-- catálogo de plantillas predefinidas (builtin_key) y versión de schema.
--
-- Idempotente. Aplicar:
--   psql "$DATABASE_URL" -f packages/db/manual-migrations/0022_clinical_records.sql

-- ── form_templates ─────────────────────────────────────────────────────────
ALTER TABLE "form_templates"
  ADD COLUMN IF NOT EXISTS "builtin_key" varchar(60);

ALTER TABLE "form_templates"
  ADD COLUMN IF NOT EXISTS "schema_version" integer NOT NULL DEFAULT 1;

-- Un tenant no puede tener dos veces la misma plantilla predefinida.
CREATE UNIQUE INDEX IF NOT EXISTS "form_templates_tenant_builtin_uq"
  ON "form_templates" ("tenant_id", "builtin_key")
  WHERE "builtin_key" IS NOT NULL;

-- ── client_forms ───────────────────────────────────────────────────────────
ALTER TABLE "client_forms"
  ADD COLUMN IF NOT EXISTS "title" varchar(255);

ALTER TABLE "client_forms"
  ADD COLUMN IF NOT EXISTS "status" varchar(20) NOT NULL DEFAULT 'draft';

ALTER TABLE "client_forms"
  ADD COLUMN IF NOT EXISTS "created_by" text;

ALTER TABLE "client_forms"
  ADD COLUMN IF NOT EXISTS "updated_by" text;

ALTER TABLE "client_forms"
  ADD COLUMN IF NOT EXISTS "updated_at" timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'client_forms_created_by_fk'
  ) THEN
    ALTER TABLE "client_forms"
      ADD CONSTRAINT "client_forms_created_by_fk"
      FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'client_forms_updated_by_fk'
  ) THEN
    ALTER TABLE "client_forms"
      ADD CONSTRAINT "client_forms_updated_by_fk"
      FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;

-- Los formularios que ya existen fueron firmados en el flujo v1.
UPDATE "client_forms"
   SET "status" = 'signed'
 WHERE "signed_at" IS NOT NULL AND "status" = 'draft';

CREATE INDEX IF NOT EXISTS "client_forms_client_idx"
  ON "client_forms" ("client_id", "created_at" DESC);

-- ── RLS ────────────────────────────────────────────────────────────────────
-- Las tablas ya tienen RLS habilitado desde 0002; las columnas nuevas quedan
-- cubiertas por las policies de tenant existentes. Nada que hacer aquí.
