ALTER TABLE "locations" ADD COLUMN "slug" varchar(255) DEFAULT '' NOT NULL;

-- Backfill: convert existing location names to slugs
UPDATE "locations"
SET "slug" = lower(
  regexp_replace(
    regexp_replace(
      translate(name, 'áéíóúÁÉÍÓÚàèìòùÀÈÌÒÙäëïöüÄËÏÖÜñÑ', 'aeiouAEIOUaeiouAEIOUaeiouAEIOUnN'),
      '[^a-zA-Z0-9\s-]', '', 'g'
    ),
    '\s+', '-', 'g'
  )
)
WHERE "slug" = '';