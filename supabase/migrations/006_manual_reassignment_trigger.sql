-- Migration 006: Single-source-of-truth trigger for lead stage changes and
-- manual/deactivation lead reassignments (prevents duplicate audit entries).
-- Safe & idempotent to run on an existing LeadTrack Supabase database after 001-005.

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

  -- Ordinary stage change: exactly one event_type = 'stage_change' row
  IF OLD.stage IS DISTINCT FROM NEW.stage THEN
    INSERT INTO public.lead_stage_history (
      lead_id, team_id, event_type, from_stage, to_stage, changed_by, changed_by_name, note
    )
    VALUES (
      NEW.id, NEW.team_id, 'stage_change', OLD.stage, NEW.stage, auth.uid(), v_actor_name, 'Stage updated'
    );
  END IF;

  -- Ownership change (manual PATCH or deactivation RPC): exactly one event_type = 'reassignment' row
  -- with from_stage = NULL and to_stage = NULL so it is never falsely recorded as a stage change.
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

-- Remove manual lead_stage_history INSERT from deactivate_and_reassign_agent() so the trigger
-- above is the single source of truth (guarantees exactly one 'reassignment' row per lead).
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

  -- Pass deactivation context to trg_leads_stage_history (transaction-local)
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
