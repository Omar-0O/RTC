-- Activate and harden `executive` ("المدير الفني" / Technical Director) hierarchy:
--   admin > executive > branch managers
-- Gives `executive` full cross-branch management matching `admin`, while blocking
-- `executive` (and branch managers) from modifying/deleting/promoting `admin` (or peer `executive`) accounts.

-- 1. Hierarchy helper functions
CREATE OR REPLACE FUNCTION public.is_strict_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = (SELECT auth.uid())
      AND role::text = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION public.target_is_admin(_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _target_user_id
      AND role::text = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION public.target_is_admin_or_exec(_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _target_user_id
      AND role::text IN ('admin', 'executive')
  );
$function$;

REVOKE EXECUTE ON FUNCTION public.is_strict_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_strict_admin() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.target_is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.target_is_admin(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.target_is_admin_or_exec(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.target_is_admin_or_exec(uuid) TO authenticated, service_role;

-- 2. Grant `executive` full cross-branch management where previously restricted to `admin` only
CREATE OR REPLACE FUNCTION public.can_manage_activity_structure(_branch_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = (SELECT auth.uid()) AND role::text IN ('admin', 'executive')
  )
  OR (
    _branch_id IS NOT NULL
    AND _branch_id = (SELECT branch_id FROM public.profiles WHERE id = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = (SELECT auth.uid())
        AND role::text IN ('branch_admin', 'supervisor', 'head_hr')
    )
  );
$function$;

DROP POLICY IF EXISTS "Admins can manage branches" ON public.branches;
CREATE POLICY "Admins can manage branches"
  ON public.branches
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin_or_exec()))
  WITH CHECK ((SELECT public.is_admin_or_exec()));

CREATE OR REPLACE FUNCTION public.get_leaderboard(
  period_type text,
  target_date timestamp with time zone DEFAULT now(),
  committee_filter uuid DEFAULT NULL::uuid
)
RETURNS TABLE(
  volunteer_id uuid,
  full_name text,
  full_name_ar text,
  avatar_url text,
  total_points bigint,
  activities_count bigint,
  level volunteer_level,
  committee_id uuid,
  committee_name text,
  committee_name_ar text
)
LANGUAGE plpgsql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  start_date TIMESTAMP WITH TIME ZONE;
  end_date_exclusive TIMESTAMP WITH TIME ZONE;
  current_month INTEGER;
BEGIN
  current_month := date_part('month', target_date);

  IF period_type = 'month' THEN
    start_date := date_trunc('month', target_date);
    end_date_exclusive := start_date + interval '1 month';
  ELSIF period_type = 'quarter' THEN
    start_date := date_trunc('quarter', target_date);
    end_date_exclusive := start_date + interval '3 months';
  ELSIF period_type = 'third_year' THEN
    IF current_month >= 9 THEN
      start_date := date_trunc('year', target_date) + interval '8 months';
      end_date_exclusive := date_trunc('year', target_date) + interval '1 year';
    ELSIF current_month >= 5 THEN
      start_date := date_trunc('year', target_date) + interval '4 months';
      end_date_exclusive := date_trunc('year', target_date) + interval '8 months';
    ELSE
      start_date := date_trunc('year', target_date);
      end_date_exclusive := date_trunc('year', target_date) + interval '4 months';
    END IF;
  ELSIF period_type = 'half_year' THEN
    IF current_month <= 6 THEN
      start_date := date_trunc('year', target_date);
      end_date_exclusive := date_trunc('year', target_date) + interval '6 months';
    ELSE
      start_date := date_trunc('year', target_date) + interval '6 months';
      end_date_exclusive := date_trunc('year', target_date) + interval '1 year';
    END IF;
  ELSIF period_type = 'year' THEN
    start_date := date_trunc('year', target_date);
    end_date_exclusive := start_date + interval '1 year';
  ELSE
    start_date := NULL;
    end_date_exclusive := NULL;
  END IF;

  RETURN QUERY
  WITH submission_stats AS (
    SELECT
      s.volunteer_id AS sub_volunteer_id,
      COALESCE(SUM(s.points_awarded), 0)::BIGINT AS sum_points,
      COUNT(s.id)::BIGINT AS cnt_activities
    FROM public.activity_submissions s
    WHERE s.status = 'approved'
      AND s.volunteer_id IS NOT NULL
      AND (start_date IS NULL OR (s.submitted_at >= start_date AND s.submitted_at < end_date_exclusive))
    GROUP BY s.volunteer_id
  )
  SELECT
    p.id,
    p.full_name,
    p.full_name_ar,
    p.avatar_url,
    COALESCE(ss.sum_points, 0)::BIGINT,
    COALESCE(ss.cnt_activities, 0)::BIGINT,
    p.level,
    p.committee_id,
    c.name,
    c.name_ar
  FROM public.profiles p
  LEFT JOIN submission_stats ss ON ss.sub_volunteer_id = p.id
  LEFT JOIN public.committees c ON p.committee_id = c.id
  WHERE p.is_active = true
    AND (committee_filter IS NULL OR p.committee_id = committee_filter)
    AND NOT EXISTS (
      SELECT 1 FROM public.user_roles ur_admin
      WHERE ur_admin.user_id = p.id AND ur_admin.role::text IN ('admin', 'executive')
    )
    AND (COALESCE(ss.sum_points, 0) > 0 OR period_type = 'all_time')
  ORDER BY
    COALESCE(ss.sum_points, 0) DESC,
    COALESCE(ss.cnt_activities, 0) DESC;
END;
$function$;

-- 3. Enforce admin > executive > branch managers boundaries in RLS
DROP POLICY IF EXISTS roles_modify_global_admin ON public.user_roles;
CREATE POLICY roles_modify_global_admin
  ON public.user_roles
  FOR ALL
  TO authenticated
  USING (
    (SELECT public.is_strict_admin())
    OR (
      (SELECT public.is_admin_or_exec())
      AND NOT public.target_is_admin_or_exec(user_id)
      AND role::text NOT IN ('admin', 'executive')
    )
  )
  WITH CHECK (
    (SELECT public.is_strict_admin())
    OR (
      (SELECT public.is_admin_or_exec())
      AND NOT public.target_is_admin_or_exec(user_id)
      AND role::text NOT IN ('admin', 'executive')
    )
  );

DROP POLICY IF EXISTS profiles_update_admin ON public.profiles;
CREATE POLICY profiles_update_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.is_strict_admin())
    OR (
      (SELECT public.is_admin_or_exec())
      AND NOT public.target_is_admin(id)
    )
    OR (
      (SELECT public.is_branch_manager())
      AND branch_id = (SELECT public.get_my_branch_id())
      AND NOT public.target_is_admin_or_exec(id)
    )
  )
  WITH CHECK (
    (SELECT public.is_strict_admin())
    OR (
      (SELECT public.is_admin_or_exec())
      AND NOT public.target_is_admin(id)
    )
    OR (
      (SELECT public.is_branch_manager())
      AND branch_id = (SELECT public.get_my_branch_id())
      AND NOT public.target_is_admin_or_exec(id)
    )
  );

DROP POLICY IF EXISTS user_features_modify ON public.user_features;
CREATE POLICY user_features_modify
  ON public.user_features
  FOR ALL
  TO authenticated
  USING (
    (SELECT public.is_strict_admin())
    OR (
      NOT public.target_is_admin_or_exec(user_id)
      AND (
        (SELECT public.is_admin_or_exec())
        OR (
          (SELECT public.is_branch_admin())
          AND branch_id = (SELECT public.get_my_branch_id())
          AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = user_features.user_id
              AND p.branch_id = (SELECT public.get_my_branch_id())
          )
        )
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_strict_admin())
    OR (
      NOT public.target_is_admin_or_exec(user_id)
      AND (
        (SELECT public.is_admin_or_exec())
        OR (
          (SELECT public.is_branch_admin())
          AND branch_id = (SELECT public.get_my_branch_id())
          AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = user_features.user_id
              AND p.branch_id = (SELECT public.get_my_branch_id())
          )
        )
      )
    )
  );

-- 4. Harden delete_user_account and update_user_password RPCs
CREATE OR REPLACE FUNCTION public.delete_user_account(target_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  requester_id UUID;
  requester_roles TEXT[];
  target_roles TEXT[];
  requester_branch UUID;
  target_branch UUID;
  target_is_ashbal BOOLEAN;
  target_is_protected BOOLEAN;
  is_authorized BOOLEAN := FALSE;
BEGIN
  requester_id := auth.uid();

  IF requester_id IS NULL THEN
    RETURN json_build_object('error', 'Unauthorized: Not authenticated');
  END IF;

  IF requester_id = target_user_id THEN
    RETURN json_build_object('error', 'Cannot delete your own account');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target_user_id) THEN
    RETURN json_build_object('error', 'Target user not found');
  END IF;

  SELECT COALESCE(array_agg(role::text), ARRAY[]::TEXT[])
  INTO requester_roles
  FROM public.user_roles
  WHERE user_id = requester_id;

  SELECT COALESCE(array_agg(role::text), ARRAY[]::TEXT[])
  INTO target_roles
  FROM public.user_roles
  WHERE user_id = target_user_id;

  SELECT branch_id INTO requester_branch
  FROM public.profiles
  WHERE id = requester_id;

  SELECT branch_id, COALESCE(is_ashbal, FALSE)
  INTO target_branch, target_is_ashbal
  FROM public.profiles
  WHERE id = target_user_id;

  SELECT EXISTS (
    SELECT 1
    FROM unnest(target_roles) AS role_name
    WHERE role_name NOT IN ('volunteer', 'committee_leader', 'marketing_member')
  )
  INTO target_is_protected;

  IF 'admin' = ANY(requester_roles) THEN
    is_authorized := TRUE;
  ELSIF 'executive' = ANY(requester_roles)
    AND NOT ('admin' = ANY(target_roles))
    AND NOT ('executive' = ANY(target_roles)) THEN
    is_authorized := TRUE;
  ELSIF requester_roles && ARRAY['head_hr', 'supervisor', 'branch_admin']::TEXT[]
    AND requester_branch IS NOT NULL
    AND requester_branch = target_branch
    AND NOT target_is_protected THEN
    is_authorized := TRUE;
  ELSIF 'head_ashbal' = ANY(requester_roles)
    AND requester_branch IS NOT NULL
    AND requester_branch = target_branch
    AND target_is_ashbal = TRUE
    AND NOT target_is_protected THEN
    is_authorized := TRUE;
  END IF;

  IF NOT is_authorized THEN
    RETURN json_build_object('error', 'Unauthorized: insufficient permissions for target user');
  END IF;

  DELETE FROM public.user_roles WHERE user_id = target_user_id;
  DELETE FROM public.profiles WHERE id = target_user_id;

  RETURN json_build_object('success', TRUE, 'message', 'User deleted successfully');
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object('error', 'Database error: ' || SQLERRM);
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_user_password(target_user_id uuid, new_password text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  requester_id UUID;
  requester_roles TEXT[];
  target_roles TEXT[];
  requester_branch UUID;
  target_branch UUID;
  target_is_ashbal BOOLEAN;
  target_is_protected BOOLEAN;
  is_authorized BOOLEAN := FALSE;
BEGIN
  requester_id := auth.uid();
  IF requester_id IS NULL THEN
    RETURN json_build_object('error', 'Unauthorized: Not authenticated');
  END IF;

  IF requester_id = target_user_id THEN
    RETURN json_build_object('error', 'Unauthorized: Use account settings to update your own password');
  END IF;

  IF new_password IS NULL OR length(trim(new_password)) < 6 THEN
    RETURN json_build_object('error', 'Password must be at least 6 characters');
  END IF;

  SELECT COALESCE(array_agg(role::text), ARRAY[]::TEXT[])
  INTO requester_roles
  FROM public.user_roles
  WHERE user_id = requester_id;

  SELECT COALESCE(array_agg(role::text), ARRAY[]::TEXT[])
  INTO target_roles
  FROM public.user_roles
  WHERE user_id = target_user_id;

  SELECT branch_id INTO requester_branch
  FROM public.profiles
  WHERE id = requester_id;

  SELECT branch_id, COALESCE(is_ashbal, FALSE)
  INTO target_branch, target_is_ashbal
  FROM public.profiles
  WHERE id = target_user_id;

  SELECT EXISTS (
    SELECT 1
    FROM unnest(target_roles) AS role_name
    WHERE role_name NOT IN ('volunteer', 'committee_leader', 'marketing_member')
  )
  INTO target_is_protected;

  IF 'admin' = ANY(requester_roles) THEN
    is_authorized := TRUE;
  ELSIF 'executive' = ANY(requester_roles)
    AND NOT ('admin' = ANY(target_roles))
    AND NOT ('executive' = ANY(target_roles)) THEN
    is_authorized := TRUE;
  ELSIF requester_roles && ARRAY['head_hr', 'hr', 'supervisor', 'branch_admin']::TEXT[]
    AND requester_branch IS NOT NULL
    AND requester_branch = target_branch
    AND NOT target_is_protected THEN
    is_authorized := TRUE;
  ELSIF 'head_ashbal' = ANY(requester_roles)
    AND requester_branch IS NOT NULL
    AND requester_branch = target_branch
    AND target_is_ashbal = TRUE
    AND NOT target_is_protected
    AND NOT ('committee_leader' = ANY(target_roles)) THEN
    is_authorized := TRUE;
  ELSIF requester_roles && ARRAY['head_quran', 'committee_leader']::TEXT[]
    AND requester_branch IS NOT NULL
    AND requester_branch = target_branch
    AND NOT target_is_protected
    AND NOT ('committee_leader' = ANY(target_roles)) THEN
    is_authorized := TRUE;
  END IF;

  IF NOT is_authorized THEN
    RETURN json_build_object('error', 'Unauthorized: insufficient permissions for target user');
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(trim(new_password), gen_salt('bf')),
      updated_at = now()
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'User not found in auth system');
  END IF;

  RETURN json_build_object(
    'success', TRUE,
    'message', 'Password updated successfully'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'error', 'Database error: ' || SQLERRM
    );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.update_user_password(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_user_password(uuid, text) TO authenticated, service_role;
