-- Booking engine: availability check function
-- Checks availability_rules, time_off, and existing bookings

CREATE OR REPLACE FUNCTION is_slot_available(
  p_tenant_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_staff_id uuid,
  p_resource_ids uuid[] DEFAULT NULL,
  p_timezone text DEFAULT 'America/Bogota'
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
  -- Las availability_rules guardan hora LOCAL de la sede. Convertimos el
  -- instante UTC a la zona horaria de la sede (p_timezone) antes de extraer
  -- día y hora, para que coincida con getAvailableSlots.
  v_day_of_week := EXTRACT(DOW FROM (p_start_at AT TIME ZONE p_timezone));
  v_time_start := (p_start_at AT TIME ZONE p_timezone)::time;
  v_time_end := (p_end_at AT TIME ZONE p_timezone)::time;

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
