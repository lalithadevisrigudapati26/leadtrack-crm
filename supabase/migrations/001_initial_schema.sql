-- LeadTrack CRM - Initial Schema, Triggers, Helper Functions & Row Level Security
-- Safe to run on a fresh Supabase PostgreSQL database.

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Custom Types (Enums)
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('master_admin', 'do', 'agent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lead_stage AS ENUM (
    'New',
    'Contacted',
    'Met',
    'Canvassing',
    'DO Meeting',
    'Proposal Submitted',
    'Policy Issued',
    'Lost'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.meeting_status AS ENUM (
    'pending',
    'approved',
    'rescheduled',
    'rejected',
    'completed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Tables
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  region text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role public.user_role NOT NULL,
  team_id uuid REFERENCES public.teams(id) ON DELETE RESTRICT,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_role_team_check CHECK (
    (role = 'master_admin' AND team_id IS NULL)
    OR (role IN ('do', 'agent') AND team_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  assigned_agent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  email text,
  phone text NOT NULL,
  company text,
  area text,
  policy_type text NOT NULL,
  estimated_premium numeric(12,2) NOT NULL DEFAULT 0 CHECK (estimated_premium >= 0),
  issued_premium numeric(12,2) NOT NULL DEFAULT 0 CHECK (issued_premium >= 0),
  policy_number text,
  stage public.lead_stage NOT NULL DEFAULT 'New',
  source text NOT NULL DEFAULT 'Referral',
  notes text,
  next_follow_up date,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT leads_issued_premium_only_when_issued CHECK (
    stage = 'Policy Issued' OR issued_premium = 0
  )
);

CREATE TABLE IF NOT EXISTS public.lead_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  event_type text NOT NULL DEFAULT 'stage_change'
    CHECK (event_type IN ('stage_change', 'reassignment', 'note')),
  from_stage public.lead_stage,
  to_stage public.lead_stage,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_by_name text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lead_stage_history_stage_required_check CHECK (
    event_type <> 'stage_change' OR to_stage IS NOT NULL
  )
);

CREATE TABLE IF NOT EXISTS public.monthly_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  agent_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  target_premium numeric(12,2) NOT NULL CHECK (target_premium >= 0),
  target_policies integer NOT NULL DEFAULT 0 CHECK (target_policies >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS monthly_targets_team_month_uidx
  ON public.monthly_targets (team_id, month)
  WHERE agent_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS monthly_targets_agent_month_uidx
  ON public.monthly_targets (agent_id, month)
  WHERE agent_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.meeting_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  agent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  do_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requested_for timestamptz NOT NULL,
  location text,
  agenda text NOT NULL,
  status public.meeting_status NOT NULL DEFAULT 'pending',
  do_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Normalize phone numbers for duplicate detection per DO team (TC13)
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

-- Prevent duplicate mobile numbers within the same DO team without leaking other agents' notes
CREATE UNIQUE INDEX IF NOT EXISTS leads_team_phone_norm_uidx
  ON public.leads (team_id, public.normalize_phone(phone));

-- Indexes for common CRM queries
CREATE INDEX IF NOT EXISTS idx_profiles_team_role ON public.profiles (team_id, role, is_active);
CREATE INDEX IF NOT EXISTS idx_leads_team_stage ON public.leads (team_id, stage);
CREATE INDEX IF NOT EXISTS idx_leads_area ON public.leads (area);
CREATE INDEX IF NOT EXISTS idx_leads_agent ON public.leads (assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_leads_last_activity ON public.leads (last_activity_at);
CREATE INDEX IF NOT EXISTS idx_stage_history_lead ON public.lead_stage_history (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meeting_requests_team_status ON public.meeting_requests (team_id, status);
CREATE INDEX IF NOT EXISTS idx_meeting_requests_agent ON public.meeting_requests (agent_id);
CREATE INDEX IF NOT EXISTS idx_monthly_targets_month ON public.monthly_targets (month, team_id);

-- 4. Updated-at & Integrity Triggers
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_monthly_targets_updated_at ON public.monthly_targets;
CREATE TRIGGER trg_monthly_targets_updated_at
  BEFORE UPDATE ON public.monthly_targets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_meeting_requests_updated_at ON public.meeting_requests;
CREATE TRIGGER trg_meeting_requests_updated_at
  BEFORE UPDATE ON public.meeting_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Ensure leads.assigned_agent_id belongs to leads.team_id and issued_premium stays 0 unless issued
CREATE OR REPLACE FUNCTION public.validate_lead_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_agent_team uuid;
  v_agent_role public.user_role;
BEGIN
  SELECT team_id, role INTO v_agent_team, v_agent_role
  FROM public.profiles
  WHERE id = NEW.assigned_agent_id;

  IF v_agent_team IS NULL OR v_agent_team <> NEW.team_id THEN
    RAISE EXCEPTION 'Assigned agent must belong to the same DO team as the lead';
  END IF;

  IF v_agent_role NOT IN ('agent', 'do') THEN
    RAISE EXCEPTION 'Leads can only be assigned to an agent or DO';
  END IF;

  -- Strictly enforce: actual issued premium only counts for Policy Issued leads
  IF NEW.stage <> 'Policy Issued' THEN
    NEW.issued_premium := 0;
  END IF;

  NEW.updated_at := now();
  NEW.last_activity_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_leads_validate ON public.leads;
CREATE TRIGGER trg_leads_validate
  BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.validate_lead_integrity();

-- Auto-record stage changes and ownership reassignments (single source of truth; prevents duplicates)
CREATE OR REPLACE FUNCTION public.record_lead_stage_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_name text;
  v_old_agent_name text;
  v_new_agent_name text;
  v_reassign_reason text;
BEGIN
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = auth.uid();
  IF v_actor_name IS NULL THEN
    v_actor_name := 'System';
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.lead_stage_history (
      lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note
    )
    VALUES (
      NEW.id, NEW.team_id, 'stage_change', NULL, NEW.stage, auth.uid(), v_actor_name, 'Lead created'
    );
    RETURN NEW;
  END IF;

  IF OLD.stage IS DISTINCT FROM NEW.stage THEN
    INSERT INTO public.lead_stage_history (
      lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note
    )
    VALUES (
      NEW.id, NEW.team_id, 'stage_change', OLD.stage, NEW.stage, auth.uid(), v_actor_name, 'Stage updated'
    );
  END IF;

  IF OLD.assigned_agent_id IS DISTINCT FROM NEW.assigned_agent_id THEN
    SELECT full_name INTO v_old_agent_name FROM public.profiles WHERE id = OLD.assigned_agent_id;
    SELECT full_name INTO v_new_agent_name FROM public.profiles WHERE id = NEW.assigned_agent_id;
    v_reassign_reason := COALESCE(NULLIF(current_setting('leadtrack.reassign_reason', true), ''), '');

    INSERT INTO public.lead_stage_history (
      lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note
    )
    VALUES (
      NEW.id,
      NEW.team_id,
      'reassignment',
      NULL,
      NULL,
      auth.uid(),
      v_actor_name,
      format(
        'Lead reassigned from %s to %s%s',
        COALESCE(v_old_agent_name, 'Previous Agent'),
        COALESCE(v_new_agent_name, 'New Agent'),
        v_reassign_reason
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_leads_stage_history ON public.leads;
CREATE TRIGGER trg_leads_stage_history
  AFTER INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.record_lead_stage_history();

-- 5. RLS Helper Functions (SECURITY DEFINER avoids infinite recursion on profiles)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_team_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT team_id FROM public.profiles
  WHERE id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_master_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'master_admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IS NOT NULL;
$$;

-- 6. Enable Row Level Security on ALL tables
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_requests ENABLE ROW LEVEL SECURITY;

-- 7. Policies: teams
DROP POLICY IF EXISTS teams_select ON public.teams;
CREATE POLICY teams_select ON public.teams
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (public.is_active_user() AND id = public.current_user_team_id())
  );

DROP POLICY IF EXISTS teams_admin_all ON public.teams;
CREATE POLICY teams_admin_all ON public.teams
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

-- 8. Policies: profiles
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR id = auth.uid()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
  );

DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id() AND role = 'agent')
  )
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id() AND role = 'agent')
  );

DROP POLICY IF EXISTS profiles_insert_admin_only ON public.profiles;
CREATE POLICY profiles_insert_admin_only ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS profiles_delete_admin_only ON public.profiles;
CREATE POLICY profiles_delete_admin_only ON public.profiles
  FOR DELETE TO authenticated
  USING (public.is_master_admin());

-- 9. Policies: leads (strict cross-DO and agent-level isolation)
DROP POLICY IF EXISTS leads_select ON public.leads;
CREATE POLICY leads_select ON public.leads
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (public.current_user_role() = 'agent' AND team_id = public.current_user_team_id() AND assigned_agent_id = auth.uid())
  );

DROP POLICY IF EXISTS leads_insert ON public.leads;
CREATE POLICY leads_insert ON public.leads
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (public.current_user_role() = 'agent' AND team_id = public.current_user_team_id() AND assigned_agent_id = auth.uid())
  );

DROP POLICY IF EXISTS leads_update ON public.leads;
CREATE POLICY leads_update ON public.leads
  FOR UPDATE TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (public.current_user_role() = 'agent' AND team_id = public.current_user_team_id() AND assigned_agent_id = auth.uid())
  )
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (public.current_user_role() = 'agent' AND team_id = public.current_user_team_id() AND assigned_agent_id = auth.uid())
  );

DROP POLICY IF EXISTS leads_delete ON public.leads;
CREATE POLICY leads_delete ON public.leads
  FOR DELETE TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
  );

-- 10. Policies: lead_stage_history
DROP POLICY IF EXISTS history_select ON public.lead_stage_history;
CREATE POLICY history_select ON public.lead_stage_history
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (
      public.current_user_role() = 'agent'
      AND team_id = public.current_user_team_id()
      AND EXISTS (
        SELECT 1 FROM public.leads l
        WHERE l.id = lead_stage_history.lead_id
          AND l.assigned_agent_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS history_insert ON public.lead_stage_history;
CREATE POLICY history_insert ON public.lead_stage_history
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (
      public.current_user_role() = 'agent'
      AND team_id = public.current_user_team_id()
      AND EXISTS (
        SELECT 1 FROM public.leads l
        WHERE l.id = lead_stage_history.lead_id
          AND l.assigned_agent_id = auth.uid()
      )
    )
  );

-- 11. Policies: monthly_targets
DROP POLICY IF EXISTS targets_select ON public.monthly_targets;
CREATE POLICY targets_select ON public.monthly_targets
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (public.current_user_role() = 'agent' AND team_id = public.current_user_team_id() AND agent_id = auth.uid())
  );

DROP POLICY IF EXISTS targets_write ON public.monthly_targets;
CREATE POLICY targets_write ON public.monthly_targets
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
  )
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
  );

-- 12. Policies: meeting_requests
DROP POLICY IF EXISTS meetings_select ON public.meeting_requests;
CREATE POLICY meetings_select ON public.meeting_requests
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (public.current_user_role() = 'agent' AND team_id = public.current_user_team_id() AND agent_id = auth.uid())
  );

DROP POLICY IF EXISTS meetings_insert ON public.meeting_requests;
CREATE POLICY meetings_insert ON public.meeting_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
    OR (
      public.current_user_role() = 'agent'
      AND team_id = public.current_user_team_id()
      AND agent_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.leads l
        WHERE l.id = meeting_requests.lead_id
          AND l.assigned_agent_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS meetings_update ON public.meeting_requests;
CREATE POLICY meetings_update ON public.meeting_requests
  FOR UPDATE TO authenticated
  USING (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
  )
  WITH CHECK (
    public.is_master_admin()
    OR (public.current_user_role() = 'do' AND team_id = public.current_user_team_id())
  );

-- 13. Atomic Agent Deactivation & Lead Reassignment RPC
CREATE OR REPLACE FUNCTION public.deactivate_and_reassign_agent(
  p_agent_id uuid,
  p_reassign_to_agent_id uuid,
  p_include_closed boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role public.user_role := public.current_user_role();
  v_caller_team uuid := public.current_user_team_id();
  v_target record;
  v_replacement record;
  v_reassigned_count integer := 0;
BEGIN
  IF v_caller_role IS NULL OR v_caller_role = 'agent' THEN
    RAISE EXCEPTION 'Forbidden: only Master Admin or DO can deactivate agents';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_agent_id;
  IF v_target.id IS NULL OR v_target.role <> 'agent' THEN
    RAISE EXCEPTION 'Agent not found';
  END IF;

  IF v_caller_role = 'do' AND v_target.team_id <> v_caller_team THEN
    RAISE EXCEPTION 'Forbidden: cannot deactivate an agent in another DO team';
  END IF;

  SELECT * INTO v_replacement FROM public.profiles WHERE id = p_reassign_to_agent_id;
  IF v_replacement.id IS NULL OR v_replacement.role <> 'agent' OR v_replacement.is_active = false THEN
    RAISE EXCEPTION 'Replacement agent must be an active agent';
  END IF;

  IF v_replacement.id = v_target.id THEN
    RAISE EXCEPTION 'Replacement agent must be different from deactivated agent';
  END IF;

  IF v_replacement.team_id <> v_target.team_id THEN
    RAISE EXCEPTION 'Replacement agent must belong to the same DO team';
  END IF;

  -- Pass deactivation context to trg_leads_stage_history (single source of truth; no duplicate rows)
  PERFORM set_config('leadtrack.reassign_reason', ' (agent deactivated)', true);

  IF p_include_closed THEN
    UPDATE public.leads
    SET assigned_agent_id = p_reassign_to_agent_id
    WHERE assigned_agent_id = p_agent_id;
  ELSE
    UPDATE public.leads
    SET assigned_agent_id = p_reassign_to_agent_id
    WHERE assigned_agent_id = p_agent_id
      AND stage NOT IN ('Policy Issued', 'Lost');
  END IF;

  GET DIAGNOSTICS v_reassigned_count = ROW_COUNT;

  PERFORM set_config('leadtrack.reassign_reason', '', true);

  UPDATE public.meeting_requests
  SET agent_id = p_reassign_to_agent_id
  WHERE agent_id = p_agent_id
    AND status IN ('pending', 'approved', 'rescheduled');

  UPDATE public.profiles
  SET is_active = false
  WHERE id = p_agent_id;

  RETURN v_reassigned_count;
END;
$$;
