-- Migration 005: Explicit event_type for reassignment/note audit entries
-- and include 'rescheduled' meetings in deactivate_and_reassign_agent().
-- Safe & idempotent to run on an existing LeadTrack Supabase database after 001-004.

ALTER TABLE public.lead_stage_history
  ADD COLUMN IF NOT EXISTS event_type text NOT NULL DEFAULT 'stage_change';

DO $$ BEGIN
  ALTER TABLE public.lead_stage_history
    ADD CONSTRAINT lead_stage_history_event_type_check
    CHECK (event_type IN ('stage_change', 'reassignment', 'note'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.lead_stage_history
  ALTER COLUMN to_stage DROP NOT NULL;

DO $$ BEGIN
  ALTER TABLE public.lead_stage_history
    ADD CONSTRAINT lead_stage_history_stage_required_check
    CHECK (event_type <> 'stage_change' OR to_stage IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Recreate stage history trigger to explicitly tag stage transitions
CREATE OR REPLACE FUNCTION public.record_lead_stage_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_name text;
BEGIN
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = auth.uid();
  IF v_actor_name IS NULL THEN
    v_actor_name := 'System';
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.lead_stage_history (lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note)
    VALUES (NEW.id, NEW.team_id, 'stage_change', NULL, NEW.stage, auth.uid(), v_actor_name, 'Lead created');
  ELSIF TG_OP = 'UPDATE' AND OLD.stage IS DISTINCT FROM NEW.stage THEN
    INSERT INTO public.lead_stage_history (lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note)
    VALUES (NEW.id, NEW.team_id, 'stage_change', OLD.stage, NEW.stage, auth.uid(), v_actor_name, 'Stage updated');
  END IF;

  RETURN NEW;
END;
$$;

-- Update atomic deactivation RPC to log explicit reassignment audit entries
-- and include 'rescheduled' meetings alongside 'pending' and 'approved'.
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
  v_caller_name text;
  v_target record;
  v_replacement record;
  v_reassigned_count integer := 0;
BEGIN
  IF v_caller_role IS NULL OR v_caller_role = 'agent' THEN
    RAISE EXCEPTION 'Forbidden: only Master Admin or DO can deactivate agents';
  END IF;

  SELECT full_name INTO v_caller_name FROM public.profiles WHERE id = auth.uid();
  IF v_caller_name IS NULL THEN
    v_caller_name := 'System';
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

  INSERT INTO public.lead_stage_history (
    lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note
  )
  SELECT
    l.id,
    l.team_id,
    'reassignment',
    NULL,
    NULL,
    auth.uid(),
    v_caller_name,
    format('Lead reassigned from %s to %s (agent deactivated)', v_target.full_name, v_replacement.full_name)
  FROM public.leads l
  WHERE l.assigned_agent_id = p_agent_id
    AND (p_include_closed OR l.stage NOT IN ('Policy Issued', 'Lost'));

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
