-- Exclusion constraint: prevents double-booking the same resource
-- Uses btree_gist extension (already enabled in init-db.sql)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'no_double_booking'
  ) THEN
    ALTER TABLE booking_resources
      ADD CONSTRAINT no_double_booking
      EXCLUDE USING gist (
        resource_id WITH =,
        tstzrange(start_at, end_at) WITH &&
      );
  END IF;
END;
$$;
