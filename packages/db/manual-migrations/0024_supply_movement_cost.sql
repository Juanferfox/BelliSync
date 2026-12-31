-- ───────────────────────────────────────────────────────────────────────────
-- Kardex de insumos: se congela el costo en cada movimiento
-- ───────────────────────────────────────────────────────────────────────────
-- Hasta ahora el costo de un consumo se calculaba al vuelo con el precio
-- ACTUAL del insumo (`supplies.cost_cents`). Eso hace que al subir un
-- proveedor sus precios cambie retroactivamente el costo de meses ya
-- cerrados. Para poder medir cuánto costó de verdad una sesión, el costo debe
-- quedar grabado en el momento del consumo.
--
--   unit_cost_cents  → costo por UNIDAD BASE (ml, g, unidad) al momento del
--                      movimiento. Numérico con decimales: un frasco de 700 ml
--                      a $30.000 da 42,857 centavos/ml y redondear ahí
--                      arrastraría error en cada consumo.
--   total_cost_cents → costo total de la línea, ya redondeado a centavos.
--
-- Idempotente. Aplicar:
--   psql "$DATABASE_URL" -f packages/db/manual-migrations/0024_supply_movement_cost.sql

ALTER TABLE "supply_movements"
  ADD COLUMN IF NOT EXISTS "unit_cost_cents" numeric(14, 4);

ALTER TABLE "supply_movements"
  ADD COLUMN IF NOT EXISTS "total_cost_cents" integer;

-- Backfill de los movimientos ya existentes con el costo actual del insumo.
-- Es una aproximación —no sabemos qué costaba entonces— pero no es peor que
-- lo que el reporte mostraba hasta hoy, y de aquí en adelante es exacto.
-- Solo se tocan las filas sin costo, así que repetirla no altera nada.
UPDATE "supply_movements" sm
SET
  "unit_cost_cents" = calc.unit_cost,
  "total_cost_cents" = ROUND(ABS(sm."delta") * calc.unit_cost)
FROM (
  SELECT
    s."id",
    CASE
      -- Con envase, el costo guardado es POR ENVASE → se baja a unidad base.
      WHEN s."container_size" IS NOT NULL AND s."container_size" > 0
        THEN s."cost_cents"::numeric / s."container_size"
      ELSE s."cost_cents"::numeric
    END AS unit_cost
  FROM "supplies" s
  WHERE s."cost_cents" IS NOT NULL
) AS calc
WHERE sm."supply_id" = calc."id"
  AND sm."unit_cost_cents" IS NULL;

-- Consultar el costo por sesión/paquete/cita es un GROUP BY sobre ref_type +
-- ref_id; sin índice eso es un seq scan del kardex completo.
CREATE INDEX IF NOT EXISTS "supply_movements_ref_idx"
  ON "supply_movements" ("tenant_id", "ref_type", "ref_id");

CREATE INDEX IF NOT EXISTS "supply_movements_client_idx"
  ON "supply_movements" ("tenant_id", "client_id", "created_at" DESC);
