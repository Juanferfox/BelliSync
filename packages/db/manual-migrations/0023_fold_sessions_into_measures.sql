-- ───────────────────────────────────────────────────────────────────────────
-- Historia clínica: el control de sesiones se pliega al control de medidas
-- ───────────────────────────────────────────────────────────────────────────
-- La sección "Control de sesiones" desaparece de la plantilla: la trazabilidad
-- del tratamiento pasa a vivir completa en "Control de medidas", que ahora
-- lleva también la fecha y el procedimiento de cada sesión.
--
-- Sin esta migración, la primera vez que se guardara una historia existente el
-- saneado contra el schema descartaría `control_sesiones` (y los campos de
-- plan) por ser claves desconocidas. Aquí se rescatan antes de que eso pase.
--
-- Idempotente: solo toca filas que todavía tienen las claves viejas.
-- Aplicar:
--   psql "$DATABASE_URL" -f packages/db/manual-migrations/0023_fold_sessions_into_measures.sql

-- 1) Las notas de pago se conservan como observación de la evolución, para no
--    perder texto escrito a mano. Va PRIMERO: el paso 2 borra esa clave.
UPDATE client_forms cf
SET data = jsonb_set(
      cf.data,
      '{medidas_observaciones}',
      to_jsonb(
        btrim(
          COALESCE(cf.data ->> 'sesiones_notas', '') ||
          CASE
            WHEN COALESCE(cf.data ->> 'medidas_observaciones', '') <> ''
            THEN E'\n' || (cf.data ->> 'medidas_observaciones')
            ELSE ''
          END
        )
      )
    )
WHERE COALESCE(cf.data ->> 'sesiones_notas', '') <> '';

-- 2) Las filas de sesiones se agregan al final del control de medidas y se
--    eliminan las claves de la sección desaparecida.
UPDATE client_forms cf
SET data =
  jsonb_set(
    cf.data
      - 'control_sesiones'
      - 'plan_valor_total'
      - 'plan_sesiones'
      - 'sesiones_notas',
    '{control_medidas}',
    COALESCE(cf.data -> 'control_medidas', '[]'::jsonb) ||
    COALESCE(
      (
        SELECT jsonb_agg(
                 jsonb_build_object(
                   'fecha',         COALESCE(s ->> 'fecha', ''),
                   'procedimiento', COALESCE(s ->> 'procedimiento', ''),
                   'peso',          '',
                   'cintura',       '',
                   'abdomen_alto',  '',
                   'abdomen_medio', '',
                   'abdomen_bajo',  '',
                   'cadera',        ''
                 )
               )
        FROM jsonb_array_elements(cf.data -> 'control_sesiones') AS s
        -- Filas totalmente vacías no aportan nada.
        WHERE COALESCE(s ->> 'fecha', '') <> ''
           OR COALESCE(s ->> 'procedimiento', '') <> ''
      ),
      '[]'::jsonb
    )
  )
WHERE cf.data ? 'control_sesiones'
  AND jsonb_typeof(cf.data -> 'control_sesiones') = 'array';
