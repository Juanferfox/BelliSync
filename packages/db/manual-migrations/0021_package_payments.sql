-- ───────────────────────────────────────────────────────────────────────────
-- Abonos (pagos parciales) de paquetes de cliente — tratamientos multi-sesión
-- ───────────────────────────────────────────────────────────────────────────
-- Idempotente. Aplicar:
--   psql "$DATABASE_URL" -f packages/db/manual-migrations/0021_package_payments.sql

CREATE TABLE IF NOT EXISTS "package_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "client_package_id" uuid NOT NULL REFERENCES "client_packages"("id") ON DELETE CASCADE,
  "amount_cents" integer NOT NULL,
  "method" varchar(30) NOT NULL DEFAULT 'cash',
  "paid_at" timestamptz NOT NULL DEFAULT now(),
  "notes" text,
  "created_by" text REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "package_payments_client_package_idx"
  ON "package_payments" ("client_package_id");

-- Para el reporte de caja: abonos por tenant en un rango de fechas.
CREATE INDEX IF NOT EXISTS "package_payments_tenant_paid_idx"
  ON "package_payments" ("tenant_id", "paid_at");

-- Backfill: los client_packages previos guardaban paid_cents como "ya pagado".
-- Sembramos un abono por ese monto para preservar esa semántica (saldo 0),
-- pero SOLO si el paquete aún no tiene abonos (idempotente).
INSERT INTO "package_payments" ("tenant_id", "client_package_id", "amount_cents", "method", "paid_at", "notes")
SELECT cp."tenant_id", cp."id", cp."paid_cents", 'cash', cp."purchased_at",
       'Migración: pago registrado al asignar el paquete'
FROM "client_packages" cp
WHERE cp."paid_cents" > 0
  AND NOT EXISTS (SELECT 1 FROM "package_payments" pp WHERE pp."client_package_id" = cp."id");
