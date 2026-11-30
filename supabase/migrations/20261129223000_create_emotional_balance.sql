-- ============================================================================
-- Migration: Emotional Balance ("الرصيد العاطفي") Participations & Monthly Target
-- Date: 2026-11-29
--
-- Purpose:
--   1. Create public.emotional_balance_submissions for tracking monthly
--      "مشاركات رصيد عاطفي" logged by project_responsible (target 10) and
--      responsible (target 20) volunteers.
--   2. Attach auto_set_branch_id trigger, composite/FK indexes, and RLS policies
--      using InitPlan scalar subqueries.
--   3. Update public.run_monthly_auto_dismissal(BOOLEAN) to enforce the monthly
--      Emotional Balance target (10 / 20) alongside regular activity targets
--      and unpaid fines on Day 1 of each month (Africa/Cairo).
--
-- Rollback:
--   1. Restore public.run_monthly_auto_dismissal(BOOLEAN) from
--      supabase/migrations/20261116170000_restrict_auto_dismissal_to_day_one.sql
--      with the pre-aggregated CTEs from 20261116130000.
--   2. DROP TABLE IF EXISTS public.emotional_balance_submissions CASCADE;
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 1. Create emotional_balance_submissions table
CREATE TABLE IF NOT EXISTS public.emotional_balance_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_volunteer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  details TEXT NOT NULL CHECK (char_length(btrim(details)) > 0),
  proof_url TEXT DEFAULT NULL,
  status public.submission_status NOT NULL DEFAULT 'approved',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  branch_id UUID DEFAULT NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT emotional_balance_no_self_submission CHECK (volunteer_id <> recipient_volunteer_id)
);

COMMENT ON TABLE public.emotional_balance_submissions IS
  'مشاركات رصيد عاطفي — Monthly emotional balance participations logged by project_responsible (target 10) and responsible (target 20) volunteers.';

-- 2. Branch propagation trigger
DROP TRIGGER IF EXISTS set_emotional_balance_branch_id ON public.emotional_balance_submissions;
CREATE TRIGGER set_emotional_balance_branch_id
  BEFORE INSERT ON public.emotional_balance_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_set_branch_id();

-- 3. Composite and foreign-key indexes
CREATE INDEX IF NOT EXISTS idx_emotional_balance_volunteer_status_submitted
  ON public.emotional_balance_submissions (volunteer_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_emotional_balance_recipient_id
  ON public.emotional_balance_submissions (recipient_volunteer_id);

CREATE INDEX IF NOT EXISTS idx_emotional_balance_branch_submitted
  ON public.emotional_balance_submissions (branch_id, submitted_at DESC)
  WHERE branch_id IS NOT NULL;

-- 4. Row-Level Security (InitPlan-optimized)
ALTER TABLE public.emotional_balance_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ebs_select" ON public.emotional_balance_submissions;
CREATE POLICY "ebs_select"
  ON public.emotional_balance_submissions
  FOR SELECT
  TO authenticated
  USING (
    volunteer_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_or_exec())
    OR (
      (
        (SELECT public.has_leadership_role())
        OR EXISTS (
          SELECT 1
          FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role::text = 'hr'
        )
      )
      AND (
        branch_id = (SELECT public.get_my_branch_id())
        OR branch_id IS NULL
      )
    )
  );

DROP POLICY IF EXISTS "ebs_insert" ON public.emotional_balance_submissions;
CREATE POLICY "ebs_insert"
  ON public.emotional_balance_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    volunteer_id = (SELECT auth.uid())
    AND volunteer_id <> recipient_volunteer_id
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND lower(COALESCE(p.level::text, '')) IN (
          'project_responsible',
          'gold',
          'responsible',
          'platinum',
          'diamond'
        )
    )
    AND (
      (SELECT public.is_admin_or_exec())
      OR branch_id IS NULL
      OR branch_id = (SELECT public.get_my_branch_id())
    )
  );

DROP POLICY IF EXISTS "ebs_delete" ON public.emotional_balance_submissions;
CREATE POLICY "ebs_delete"
  ON public.emotional_balance_submissions
  FOR DELETE
  TO authenticated
  USING (
    volunteer_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_or_exec())
    OR (
      (
        (SELECT public.has_leadership_role())
        OR EXISTS (
          SELECT 1
          FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role::text = 'hr'
        )
      )
      AND (
        branch_id = (SELECT public.get_my_branch_id())
        OR branch_id IS NULL
      )
    )
  );

DROP POLICY IF EXISTS "ebs_update" ON public.emotional_balance_submissions;
CREATE POLICY "ebs_update"
  ON public.emotional_balance_submissions
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR (
      (
        (SELECT public.has_leadership_role())
        OR EXISTS (
          SELECT 1
          FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role::text = 'hr'
        )
      )
      AND (
        branch_id = (SELECT public.get_my_branch_id())
        OR branch_id IS NULL
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      (
        (SELECT public.has_leadership_role())
        OR EXISTS (
          SELECT 1
          FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role::text = 'hr'
        )
      )
      AND (
        branch_id = (SELECT public.get_my_branch_id())
        OR branch_id IS NULL
      )
    )
  );

-- 5. Update monthly automatic dismissal function to evaluate Emotional Balance targets
CREATE OR REPLACE FUNCTION public.run_monthly_auto_dismissal(
  p_force BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_cairo_now TIMESTAMP := v_now AT TIME ZONE 'Africa/Cairo';
  v_cairo_day INTEGER := EXTRACT(DAY FROM v_cairo_now)::INTEGER;
  v_current_ym TEXT := to_char(v_cairo_now, 'YYYY-MM');
  v_curr_month_start TIMESTAMPTZ := date_trunc('month', v_cairo_now) AT TIME ZONE 'Africa/Cairo';
  v_prev_month_start TIMESTAMPTZ := (date_trunc('month', v_cairo_now) - interval '1 month') AT TIME ZONE 'Africa/Cairo';
  v_emotional_dismissal_active BOOLEAN := (v_current_ym >= '2027-01');
  v_dismissed_count INTEGER := 0;
BEGIN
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
        WHEN NOT v_emotional_dismissal_active THEN 0
        WHEN lower(COALESCE(p.level::text, '')) IN ('responsible', 'platinum', 'diamond') THEN 20
        WHEN lower(COALESCE(p.level::text, '')) IN ('project_responsible', 'gold') THEN 10
        ELSE 0
      END AS required_emotional_target,
      COALESCE(ac.approved_count, 0) AS approved_count,
      COALESCE(eac.approved_count, 0) AS emotional_approved_count,
      (uf.volunteer_id IS NOT NULL) AS has_unpaid_fine
    FROM public.profiles p
    LEFT JOIN approved_counts ac ON ac.volunteer_id = p.id
    LEFT JOIN emotional_approved_counts eac ON eac.volunteer_id = p.id
    LEFT JOIN unpaid_fines uf ON uf.volunteer_id = p.id
    WHERE p.is_active = true
      AND p.auto_dismissal_enabled = true
      AND COALESCE(p.is_ashbal, false) = false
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
$$;

GRANT EXECUTE ON FUNCTION public.run_monthly_auto_dismissal(BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.run_monthly_auto_dismissal(BOOLEAN) TO service_role;

-- 6. Disable automatic dismissal for all Ashbal ("الأشبال") volunteers
UPDATE public.profiles
SET auto_dismissal_enabled = false
WHERE COALESCE(is_ashbal, false) = true
  AND auto_dismissal_enabled = true;

CREATE OR REPLACE FUNCTION public.disable_auto_dismissal_for_ashbal()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(NEW.is_ashbal, false) = true THEN
    NEW.auto_dismissal_enabled := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_disable_auto_dismissal_for_ashbal ON public.profiles;
CREATE TRIGGER trg_disable_auto_dismissal_for_ashbal
  BEFORE INSERT OR UPDATE OF is_ashbal, auto_dismissal_enabled ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.disable_auto_dismissal_for_ashbal();

ANALYZE public.emotional_balance_submissions;

COMMIT;
