-- Migration 002: Enforce normalized duplicate phone uniqueness per DO team (TC13)
-- Safe to run on an existing LeadTrack Supabase database.

CREATE OR REPLACE FUNCTION public.normalize_phone(p_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_digits text;
BEGIN
  v_digits := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  IF length(v_digits) = 12 AND left(v_digits, 2) = '91' THEN
    RETURN substr(v_digits, 3);
  END IF;
  IF length(v_digits) = 11 AND left(v_digits, 1) = '0' THEN
    RETURN substr(v_digits, 2);
  END IF;
  RETURN v_digits;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS leads_team_phone_norm_uidx
  ON public.leads (team_id, public.normalize_phone(phone));
