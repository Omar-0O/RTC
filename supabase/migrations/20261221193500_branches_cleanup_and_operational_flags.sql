-- Migration 3A: Clean up duplicate empty branch, add operational flags & unique indexes,
-- add branch_id to ethics root tables, add missing auto_set_branch_id triggers,
-- harden run_monthly_auto_dismissal per-branch, and fix advisor warnings.

-- 1. Safely delete duplicate empty branch 'Faisel' (code 'Fa') if and only if unreferenced
DELETE FROM public.branches b
WHERE b.name = 'Faisel'
  AND lower(b.code) = 'fa'
  AND b.is_default = false
  AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.branch_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM public.committees c WHERE c.branch_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM public.activity_types a WHERE a.branch_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM public.courses co WHERE co.branch_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM public.activity_submissions s WHERE s.branch_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM public.rooms r WHERE r.branch_id = b.id);

-- 2. Normalize branch codes to lowercase trimmed
UPDATE public.branches
SET code = lower(trim(code))
WHERE code IS NOT NULL;

-- 3. Add operational flags to branches (new branches default to auto_dismissal_enabled = false for safe grace period)
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_dismissal_enabled boolean NOT NULL DEFAULT false;

UPDATE public.branches
SET auto_dismissal_enabled = true
WHERE is_default = true;

-- 4. Prevent duplicate branch codes and names (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS branches_code_lower_uidx
  ON public.branches (lower(code))
  WHERE code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS branches_name_lower_uidx
  ON public.branches (lower(name));

-- 5. Ensure missing auto_set_branch_id triggers exist
DROP TRIGGER IF EXISTS trg_auto_branch_rooms ON public.rooms;
CREATE TRIGGER trg_auto_branch_rooms
  BEFORE INSERT ON public.rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

DROP TRIGGER IF EXISTS trg_auto_branch_activity_structure_nodes ON public.activity_structure_nodes;
CREATE TRIGGER trg_auto_branch_activity_structure_nodes
  BEFORE INSERT ON public.activity_structure_nodes
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

DROP TRIGGER IF EXISTS trg_auto_branch_activity_structure_edges ON public.activity_structure_edges;
CREATE TRIGGER trg_auto_branch_activity_structure_edges
  BEFORE INSERT ON public.activity_structure_edges
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

DROP TRIGGER IF EXISTS trg_auto_branch_activity_structure_root_meta ON public.activity_structure_root_meta;
CREATE TRIGGER trg_auto_branch_activity_structure_root_meta
  BEFORE INSERT ON public.activity_structure_root_meta
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

-- 6. Add branch_id to ethics root tables (expand -> backfill -> enforce)
ALTER TABLE public.competition_participants
  ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE CASCADE;

UPDATE public.competition_participants cp
SET branch_id = COALESCE(
  (SELECT p.branch_id FROM public.profiles p WHERE p.id = cp.created_by),
  public.get_default_branch_id()
)
WHERE cp.branch_id IS NULL;

ALTER TABLE public.competition_participants
  ALTER COLUMN branch_id SET DEFAULT public.get_default_branch_id(),
  ALTER COLUMN branch_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_competition_participants_branch_id
  ON public.competition_participants (branch_id);

DROP TRIGGER IF EXISTS trg_auto_branch_competition_participants ON public.competition_participants;
CREATE TRIGGER trg_auto_branch_competition_participants
  BEFORE INSERT ON public.competition_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

ALTER TABLE public.ethics_calls
  ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE CASCADE;

UPDATE public.ethics_calls ec
SET branch_id = COALESCE(
  (SELECT p.branch_id FROM public.profiles p WHERE p.id = ec.created_by),
  public.get_default_branch_id()
)
WHERE ec.branch_id IS NULL;

ALTER TABLE public.ethics_calls
  ALTER COLUMN branch_id SET DEFAULT public.get_default_branch_id(),
  ALTER COLUMN branch_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ethics_calls_branch_id
  ON public.ethics_calls (branch_id);

DROP TRIGGER IF EXISTS trg_auto_branch_ethics_calls ON public.ethics_calls;
CREATE TRIGGER trg_auto_branch_ethics_calls
  BEFORE INSERT ON public.ethics_calls
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

-- 7. Harden run_monthly_auto_dismissal: global admin check when called via RPC + respect per-branch flags
CREATE OR REPLACE FUNCTION public.run_monthly_auto_dismissal(p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_cairo_now TIMESTAMP := v_now AT TIME ZONE 'Africa/Cairo';
  v_cairo_day INTEGER := EXTRACT(DAY FROM v_cairo_now)::INTEGER;
  v_current_ym TEXT := to_char(v_cairo_now, 'YYYY-MM');
  v_curr_month_start TIMESTAMPTZ := date_trunc('month', v_cairo_now) AT TIME ZONE 'Africa/Cairo';
  v_prev_month_start TIMESTAMPTZ := (date_trunc('month', v_cairo_now) - interval '1 month') AT TIME ZONE 'Africa/Cairo';
  v_dismissed_count INTEGER := 0;
BEGIN
  -- When invoked via PostgREST/RPC (not internal cron), restrict to global admins
  IF auth.uid() IS NOT NULL AND NOT public.is_global_admin() THEN
    RAISE EXCEPTION 'Forbidden: global admin access required';
  END IF;

  -- Automatic dismissal check only runs on the 1st day of the month
  IF NOT p_force AND v_cairo_day <> 1 THEN
    RETURN jsonb_build_object(
      'skipped', true,
      'reason', 'not_first_of_month',
      'cairo_day', v_cairo_day,
      'year_month', v_current_ym
    );
  END IF;

  -- Idempotency check: only run once per calendar month unless p_force = true
  IF NOT p_force AND EXISTS (
    SELECT 1 FROM public.monthly_auto_dismissal_runs WHERE year_month = v_current_ym
  ) THEN
    RETURN jsonb_build_object(
      'already_ran', true,
      'year_month', v_current_ym
    );
  END IF;

  WITH approved_counts AS (
    SELECT
      s.volunteer_id,
      COUNT(*) AS approved_count
    FROM public.activity_submissions s
    WHERE s.status = 'approved'
      AND s.fine_type_id IS NULL
      AND s.volunteer_id IS NOT NULL
      AND s.submitted_at >= v_prev_month_start
      AND s.submitted_at < v_curr_month_start
    GROUP BY s.volunteer_id
  ),
  emotional_approved_counts AS (
    SELECT
      e.volunteer_id,
      COUNT(*) AS approved_count
    FROM public.emotional_balance_submissions e
    WHERE e.status = 'approved'
      AND e.submitted_at >= v_prev_month_start
      AND e.submitted_at < v_curr_month_start
    GROUP BY e.volunteer_id
  ),
  unpaid_fines AS (
    SELECT DISTINCT vf.volunteer_id
    FROM public.volunteer_fines vf
    WHERE COALESCE(vf.is_paid, false) = false
  ),
  volunteer_eval AS (
    SELECT
      p.id,
      CASE
        WHEN lower(COALESCE(p.level::text, '')) IN ('project_responsible', 'gold', 'responsible', 'platinum', 'diamond') THEN 8
        ELSE 4
      END AS required_target,
      CASE
        WHEN lower(COALESCE(p.level::text, '')) IN ('responsible', 'platinum', 'diamond') THEN 20
        WHEN lower(COALESCE(p.level::text, '')) IN ('project_responsible', 'gold') THEN 10
        ELSE 0
      END AS required_emotional_target,
      COALESCE(ac.approved_count, 0) AS approved_count,
      COALESCE(eac.approved_count, 0) AS emotional_approved_count,
      (uf.volunteer_id IS NOT NULL) AS has_unpaid_fine
    FROM public.profiles p
    JOIN public.branches b ON b.id = p.branch_id
    LEFT JOIN approved_counts ac ON ac.volunteer_id = p.id
    LEFT JOIN emotional_approved_counts eac ON eac.volunteer_id = p.id
    LEFT JOIN unpaid_fines uf ON uf.volunteer_id = p.id
    WHERE p.is_active = true
      AND p.auto_dismissal_enabled = true
      AND COALESCE(b.is_active, true) = true
      AND COALESCE(b.auto_dismissal_enabled, false) = true
      AND lower(COALESCE(p.email, '')) NOT IN ('medaniparticipations@rtc.org', 'kiosk@rtc.internal')
      AND COALESCE(p.join_date::timestamptz, p.created_at) < v_curr_month_start
      AND NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = p.id
          AND ur.role::text IN ('admin', 'executive')
      )
  ),
  to_dismiss AS (
    SELECT
      ve.id,
      CASE
        WHEN ve.approved_count < ve.required_target AND ve.has_unpaid_fine THEN 'target_and_fine'
        WHEN ve.required_emotional_target > 0 AND ve.emotional_approved_count < ve.required_emotional_target AND ve.has_unpaid_fine THEN 'emotional_target_and_fine'
        WHEN ve.approved_count < ve.required_target AND ve.required_emotional_target > 0 AND ve.emotional_approved_count < ve.required_emotional_target THEN 'both_targets_not_met'
        WHEN ve.required_emotional_target > 0 AND ve.emotional_approved_count < ve.required_emotional_target THEN 'emotional_target_not_met'
        WHEN ve.approved_count < ve.required_target THEN 'target_not_met'
        ELSE 'unpaid_fine'
      END AS reason
    FROM volunteer_eval ve
    WHERE ve.approved_count < ve.required_target
       OR (ve.required_emotional_target > 0 AND ve.emotional_approved_count < ve.required_emotional_target)
       OR ve.has_unpaid_fine = true
  ),
  updated AS (
    UPDATE public.profiles p
    SET
      is_active = false,
      dismissal_reason = td.reason,
      dismissed_at = v_now,
      updated_at = v_now
    FROM to_dismiss td
    WHERE p.id = td.id
    RETURNING p.id
  )
  SELECT COUNT(*) INTO v_dismissed_count FROM updated;

  INSERT INTO public.monthly_auto_dismissal_runs (year_month, executed_at, dismissed_count)
  VALUES (v_current_ym, v_now, v_dismissed_count)
  ON CONFLICT (year_month) DO UPDATE SET
    executed_at = EXCLUDED.executed_at,
    dismissed_count = EXCLUDED.dismissed_count;

  RETURN jsonb_build_object(
    'already_ran', false,
    'year_month', v_current_ym,
    'dismissed_count', v_dismissed_count
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.run_monthly_auto_dismissal(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_monthly_auto_dismissal(boolean) TO authenticated, service_role;

-- 8. Fix advisor lint 0011_function_search_path_mutable
ALTER FUNCTION public.get_branch_top_volunteers(uuid, boolean) SET search_path = public, pg_temp;

-- 9. Revoke anon EXECUTE on non-kiosk SECURITY DEFINER RPCs/triggers (preserve kiosk reads)
REVOKE EXECUTE ON FUNCTION public.activity_structure_reattach_children() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.activity_structure_validate_node() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_activity_structure(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_leadership_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.prevent_duplicate_monthly_emotional_balance() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_user_password(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_activity_structure(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_leadership_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_user_password(uuid, text) TO authenticated, service_role;

-- 10. Scope user_can_manage_event helper by branch to stop cross-branch privilege leak
CREATE OR REPLACE FUNCTION public.user_can_manage_event(event_committee_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    r RECORD;
    mapped_committee TEXT;
    v_uid uuid := auth.uid();
    v_branch uuid;
BEGIN
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Global admins / executives can manage events in all branches
    IF public.is_global_admin() THEN
        RETURN TRUE;
    END IF;

    v_branch := public.get_my_branch_id();
    IF v_branch IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Branch-scoped supervisors / branch admins / head_events can manage events in their own branch only
    IF EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_id = v_uid
          AND role::TEXT IN ('branch_admin', 'supervisor', 'head_events')
    ) THEN
        RETURN EXISTS (
            SELECT 1 FROM public.committees c
            WHERE c.id = event_committee_id
              AND c.branch_id = v_branch
        );
    END IF;

    -- Other head roles can manage events for their matching committee in their own branch
    FOR r IN SELECT role::TEXT AS role_name FROM public.user_roles WHERE user_id = v_uid LOOP
        mapped_committee := public.get_committee_name_for_role(r.role_name);
        IF mapped_committee IS NOT NULL THEN
            IF EXISTS (
                SELECT 1 FROM public.committees c
                WHERE c.id = event_committee_id
                  AND c.name = mapped_committee
                  AND c.branch_id = v_branch
            ) THEN
                RETURN TRUE;
            END IF;
        END IF;
    END LOOP;

    RETURN FALSE;
END;
$function$;
