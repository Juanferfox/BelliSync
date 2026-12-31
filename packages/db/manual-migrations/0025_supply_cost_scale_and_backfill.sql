
CREATE TABLE IF NOT EXISTS "manual_migrations" (
  "name" text PRIMARY KEY,
  "applied_at" timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "manual_migrations" WHERE "name" = '0025_supply_cost_scale'
  ) THEN
    UPDATE "supplies"
      SET "cost_cents" = ROUND("cost_cents"::numeric / 100)
      WHERE "cost_cents" IS NOT NULL;

    UPDATE "supply_movements"
      SET "unit_cost_cents"  = "unit_cost_cents" / 100,
          "total_cost_cents" = ROUND("total_cost_cents"::numeric / 100)
      WHERE "unit_cost_cents" IS NOT NULL;

    INSERT INTO "manual_migrations" ("name") VALUES ('0025_supply_cost_scale');
  END IF;
END $$;

UPDATE "supply_movements" sm
SET
  "unit_cost_cents" = calc.unit_cost,
  "total_cost_cents" = ROUND(ABS(sm."delta") * calc.unit_cost)
FROM (
  SELECT
    s."id",
    CASE
      WHEN s."container_size" IS NOT NULL AND s."container_size" > 0
        THEN s."cost_cents"::numeric / s."container_size"
      ELSE s."cost_cents"::numeric
    END AS unit_cost
  FROM "supplies" s
  WHERE s."cost_cents" IS NOT NULL
) AS calc
WHERE sm."supply_id" = calc."id"
  AND sm."unit_cost_cents" IS NULL;
