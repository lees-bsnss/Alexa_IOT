-- Run in the Supabase SQL Editor for the existing public.bin_readings table.
-- The ESP32 uses the publishable key, which maps to the anon database role.
-- The anon role needs SELECT for PostgREST conflict handling and INSERT for
-- uploads. Access is scoped by device_id, but this is not strong device
-- authentication because a publishable key and device_id can be copied.

ALTER TABLE public.bin_readings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.bin_readings FROM PUBLIC, anon;
GRANT SELECT, INSERT ON TABLE public.bin_readings TO anon;
GRANT SELECT ON TABLE public.bin_readings TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;

DO $$
DECLARE
  sequence_name text;
BEGIN
  sequence_name := pg_get_serial_sequence('public.bin_readings', 'id');
  IF sequence_name IS NOT NULL THEN
    EXECUTE format(
      'REVOKE ALL ON SEQUENCE %s FROM PUBLIC, anon',
      sequence_name::regclass
    );
    EXECUTE format(
      'GRANT USAGE ON SEQUENCE %s TO anon',
      sequence_name::regclass
    );
  END IF;
END
$$;

DROP POLICY IF EXISTS bin_readings_dashboard_read
ON public.bin_readings;
CREATE POLICY bin_readings_dashboard_read
ON public.bin_readings
FOR SELECT
TO authenticated
USING (public.current_user_can_access_monitoring());

DROP POLICY IF EXISTS esp32_bin_readings_select
ON public.bin_readings;
CREATE POLICY esp32_bin_readings_select
ON public.bin_readings
FOR SELECT
TO anon
USING (device_id = 'waste-sorter-1');

DROP POLICY IF EXISTS esp32_bin_readings_insert
ON public.bin_readings;
CREATE POLICY esp32_bin_readings_insert
ON public.bin_readings
FOR INSERT
TO anon
WITH CHECK (device_id = 'waste-sorter-1');
