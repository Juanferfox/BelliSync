CREATE TYPE "public"."booking_status" AS ENUM('pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show');--> statement-breakpoint
CREATE TABLE "booking_resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"resource_id" uuid NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "booking_services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"price_cents" integer NOT NULL,
	"duration_minutes" integer NOT NULL,
	"commission_cents" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "booking_status_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_status" "booking_status",
	"to_status" "booking_status" NOT NULL,
	"changed_by" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid,
	"staff_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"status" "booking_status" DEFAULT 'pending' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "booking_resources" ADD CONSTRAINT "booking_resources_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_resources" ADD CONSTRAINT "booking_resources_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_services" ADD CONSTRAINT "booking_services_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_services" ADD CONSTRAINT "booking_services_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_status_log" ADD CONSTRAINT "booking_status_log_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;

-- ── GIST exclusion constraint: prevents double-booking the same resource ──────
CREATE EXTENSION IF NOT EXISTS btree_gist;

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

-- ── Availability check function ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION is_slot_available(
  p_tenant_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_staff_id uuid,
  p_resource_ids uuid[] DEFAULT NULL
) RETURNS TABLE (available boolean, reason text)
LANGUAGE plpgsql
AS $$
DECLARE
  v_day_of_week int;
  v_time_start time;
  v_time_end time;
  v_rule_exists boolean;
  v_has_time_off boolean;
  v_conflict_count int;
  v_resource_id uuid;
BEGIN
  v_day_of_week := EXTRACT(DOW FROM p_start_at AT TIME ZONE 'UTC');
  v_time_start := p_start_at::time;
  v_time_end := p_end_at::time;

  -- 1. Check staff availability rules (working hours)
  SELECT EXISTS(
    SELECT 1 FROM availability_rules ar
    WHERE ar.tenant_id = p_tenant_id
      AND (ar.staff_id = p_staff_id OR ar.staff_id IS NULL)
      AND (ar.day_of_week = v_day_of_week OR ar.day_of_week IS NULL)
      AND ar.start_time <= v_time_start
      AND ar.end_time >= v_time_end
      AND (ar.valid_from IS NULL OR ar.valid_from <= p_start_at)
      AND (ar.valid_until IS NULL OR ar.valid_until >= p_end_at)
  ) INTO v_rule_exists;

  IF NOT v_rule_exists THEN
    available := false;
    reason := format('Staff not available at %s on day %s', v_time_start::text, v_day_of_week);
    RETURN NEXT;
    RETURN;
  END IF;

  -- 2. Check time off
  SELECT EXISTS(
    SELECT 1 FROM time_off tfo
    WHERE tfo.tenant_id = p_tenant_id
      AND tfo.staff_id = p_staff_id
      AND tfo.start_at < p_end_at
      AND tfo.end_at > p_start_at
  ) INTO v_has_time_off;

  IF v_has_time_off THEN
    available := false;
    reason := 'Staff has time off during this period';
    RETURN NEXT;
    RETURN;
  END IF;

  -- 3. Check existing bookings for staff conflict
  SELECT count(*) INTO v_conflict_count
  FROM bookings b
  WHERE b.tenant_id = p_tenant_id
    AND b.staff_id = p_staff_id
    AND b.status NOT IN ('cancelled', 'no_show')
    AND b.start_at < p_end_at
    AND b.end_at > p_start_at;

  IF v_conflict_count > 0 THEN
    available := false;
    reason := format('Staff has %s conflicting booking(s)', v_conflict_count);
    RETURN NEXT;
    RETURN;
  END IF;

  -- 4. Check resource conflicts (if resources provided)
  IF p_resource_ids IS NOT NULL AND array_length(p_resource_ids, 1) > 0 THEN
    FOREACH v_resource_id IN ARRAY p_resource_ids
    LOOP
      SELECT count(*) INTO v_conflict_count
      FROM booking_resources br
      JOIN bookings b ON b.id = br.booking_id AND b.status NOT IN ('cancelled', 'no_show')
      WHERE br.resource_id = v_resource_id
        AND br.start_at < p_end_at
        AND br.end_at > p_start_at;

      IF v_conflict_count > 0 THEN
        available := false;
        reason := format('Resource %s has %s conflicting booking(s)', v_resource_id, v_conflict_count);
        RETURN NEXT;
        RETURN;
      END IF;
    END LOOP;
  END IF;

  -- All checks passed
  available := true;
  reason := 'Slot available';
  RETURN NEXT;
END;
$$;

-- ── RLS: booking tables ───────────────────────────────────────────────────────
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings FORCE ROW LEVEL SECURITY;
ALTER TABLE booking_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_resources FORCE ROW LEVEL SECURITY;
ALTER TABLE booking_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_services FORCE ROW LEVEL SECURITY;
ALTER TABLE booking_status_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_status_log FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation" ON bookings;
CREATE POLICY "tenant_isolation" ON bookings
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- booking_resources, booking_services, booking_status_log are isolated via
-- their FK to bookings (cascade), but we add RLS anyway for defense in depth.
DROP POLICY IF EXISTS "tenant_isolation" ON booking_resources;
CREATE POLICY "tenant_isolation" ON booking_resources
  FOR ALL
  USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  );

DROP POLICY IF EXISTS "tenant_isolation" ON booking_services;
CREATE POLICY "tenant_isolation" ON booking_services
  FOR ALL
  USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  );

DROP POLICY IF EXISTS "tenant_isolation" ON booking_status_log;
CREATE POLICY "tenant_isolation" ON booking_status_log
  FOR ALL
  USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  );