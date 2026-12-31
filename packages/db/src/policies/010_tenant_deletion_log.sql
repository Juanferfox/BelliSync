-- 010_tenant_deletion_log.sql
-- Registro PERMANENTE de borrados de tenant. Global (sin FK a tenants, que se
-- elimina) y sin RLS. Sobrevive a la eliminación para tener trazabilidad de
-- quién borró qué negocio y cuándo.
--
-- Aplicar:
--   psql "$DATABASE_URL" -f packages/db/src/policies/010_tenant_deletion_log.sql

CREATE TABLE IF NOT EXISTS tenant_deletion_log (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL,
  tenant_slug       text NOT NULL,
  tenant_name       text NOT NULL,
  deleted_by_user_id text,
  deleted_by_email  text NOT NULL,
  snapshot          jsonb,
  created_at        timestamptz NOT NULL DEFAULT now()
);
