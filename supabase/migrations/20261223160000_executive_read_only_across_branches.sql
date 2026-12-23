-- Enforce strict Read-Only across all branches for the Technical Director (`executive`) role.
-- Preserves full cross-branch SELECT access via `public.is_admin_or_exec()` while blocking
-- INSERT/UPDATE/DELETE via Postgres RESTRICTIVE RLS policies and SECURITY DEFINER write RPCs
-- (allowing only self-profile updates on `public.profiles` for heartbeat/account settings).

-- 1. Helper: true iff caller holds `executive` and does NOT hold `admin`
CREATE OR REPLACE FUNCTION public.is_read_only_executive()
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
      AND role::text = 'executive'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = (SELECT auth.uid())
      AND role::text = 'admin'
  );
$function$;

REVOKE EXECUTE ON FUNCTION public.is_read_only_executive() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_read_only_executive() TO authenticated, service_role;

-- 2. Apply RESTRICTIVE write-blocking RLS policies across every RLS-enabled table in public
DO $$
DECLARE
  tbl text;
BEGIN
  FOR tbl IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity = true
    ORDER BY c.relname
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'executive_readonly_block_insert'
    ) THEN
      EXECUTE format(
        'CREATE POLICY executive_readonly_block_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT (SELECT public.is_read_only_executive()))',
        tbl
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'executive_readonly_block_update'
    ) THEN
      IF tbl = 'profiles' THEN
        EXECUTE format(
          'CREATE POLICY executive_readonly_block_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT (SELECT public.is_read_only_executive()) OR id = (SELECT auth.uid())) WITH CHECK (NOT (SELECT public.is_read_only_executive()) OR id = (SELECT auth.uid()))',
          tbl
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY executive_readonly_block_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT (SELECT public.is_read_only_executive())) WITH CHECK (NOT (SELECT public.is_read_only_executive()))',
          tbl
        );
      END IF;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'executive_readonly_block_delete'
    ) THEN
      EXECUTE format(
        'CREATE POLICY executive_readonly_block_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (NOT (SELECT public.is_read_only_executive()))',
        tbl
      );
    END IF;
  END LOOP;
END;
$$;

-- 3. Restrict SECURITY DEFINER write RPCs so `executive` cannot mutate records via RPCs
CREATE OR REPLACE FUNCTION public.is_global_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role::text = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_activity_structure(_branch_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = (SELECT auth.uid()) AND role::text = 'admin'
  )
  OR (
    NOT public.is_read_only_executive()
    AND _branch_id IS NOT NULL
    AND _branch_id = (SELECT branch_id FROM public.profiles WHERE id = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = (SELECT auth.uid())
        AND role::text IN ('branch_admin', 'supervisor', 'head_hr')
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_course_children(_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT NOT public.is_read_only_executive()
    AND (
      public.is_strict_admin()
      OR EXISTS (
        SELECT 1
        FROM public.courses c
        WHERE c.id = _course_id
          AND c.branch_id = public.get_my_branch_id()
          AND (
            public.has_leadership_role()
            OR c.created_by = (SELECT auth.uid())
            OR EXISTS (
              SELECT 1 FROM public.user_roles ur
              WHERE ur.user_id = (SELECT auth.uid())
                AND ur.role::text = 'marketing_member'
            )
            OR EXISTS (
              SELECT 1 FROM public.course_organizers co
              WHERE co.course_id = c.id AND co.volunteer_id = (SELECT auth.uid())
            )
            OR EXISTS (
              SELECT 1 FROM public.course_marketers cm
              WHERE cm.course_id = c.id AND cm.volunteer_id = (SELECT auth.uid())
            )
            OR EXISTS (
              SELECT 1 FROM public.trainers t
              WHERE t.user_id = (SELECT auth.uid())
                AND (
                  t.id = c.trainer_id
                  OR EXISTS (
                    SELECT 1 FROM public.course_trainers ct
                    WHERE ct.course_id = c.id AND ct.trainer_id = t.id
                  )
                )
            )
          )
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_event_children(_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT NOT public.is_read_only_executive()
    AND (
      public.is_strict_admin()
      OR EXISTS (
        SELECT 1
        FROM public.events e
        WHERE e.id = _event_id
          AND e.branch_id = public.get_my_branch_id()
          AND (
            public.has_leadership_role()
            OR public.user_can_manage_event(e.committee_id)
            OR EXISTS (
              SELECT 1 FROM public.event_organizers eo
              WHERE eo.event_id = e.id AND eo.volunteer_id = (SELECT auth.uid())
            )
          )
      )
    );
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
  target_has_leadership_role BOOLEAN;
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
    FROM public.user_roles
    WHERE user_id = target_user_id
      AND NOT public.is_delegated_role(role)
  )
  INTO target_is_protected;

  SELECT EXISTS (
    SELECT 1
    FROM unnest(target_roles) AS role_name
    WHERE role_name NOT IN ('volunteer', 'marketing_member')
  )
  INTO target_has_leadership_role;

  IF 'admin' = ANY(requester_roles) THEN
    is_authorized := TRUE;
  ELSIF 'executive' = ANY(requester_roles) THEN
    is_authorized := FALSE;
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
    AND NOT target_has_leadership_role THEN
    is_authorized := TRUE;
  ELSIF requester_roles && ARRAY['head_quran', 'committee_leader']::TEXT[]
    AND requester_branch IS NOT NULL
    AND requester_branch = target_branch
    AND NOT target_is_protected
    AND NOT target_has_leadership_role THEN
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

CREATE OR REPLACE FUNCTION public.award_ethics_call_points(participants jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  requester_id uuid := auth.uid();
  requester_branch uuid;
  is_global_admin boolean;
  participant jsonb;
  volunteer_id uuid;
  activity_type_id uuid;
  committee_id uuid;
  volunteer_branch uuid;
  activity_type_branch uuid;
  activity_type_committee uuid;
  points_to_award integer;
  wore_vest boolean;
  submitted_at timestamptz;
  description text;
BEGIN
  IF requester_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF public.is_read_only_executive() THEN
    RAISE EXCEPTION 'Forbidden: technical director account is read-only';
  END IF;

  SELECT profile.branch_id
  INTO requester_branch
  FROM public.profiles profile
  WHERE profile.id = requester_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = requester_id
      AND role::text = 'admin'
  )
  INTO is_global_admin;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = requester_id
      AND role::text IN ('admin', 'supervisor', 'head_ethics')
  ) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF NOT is_global_admin AND requester_branch IS NULL THEN
    RAISE EXCEPTION 'Requester branch is required';
  END IF;

  IF jsonb_typeof(participants) IS DISTINCT FROM 'array'
    OR jsonb_array_length(participants) = 0
    OR jsonb_array_length(participants) > 500 THEN
    RAISE EXCEPTION 'Invalid participants payload';
  END IF;

  FOR participant IN SELECT value FROM jsonb_array_elements(participants)
  LOOP
    IF jsonb_typeof(participant) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Invalid participant record';
    END IF;

    volunteer_id := NULLIF(participant->>'volunteer_id', '')::uuid;
    activity_type_id := NULLIF(participant->>'activity_type_id', '')::uuid;
    committee_id := NULLIF(participant->>'committee_id', '')::uuid;
    wore_vest := COALESCE((participant->>'wore_vest')::boolean, false);
    submitted_at := COALESCE(NULLIF(participant->>'submitted_at', '')::timestamptz, now());
    description := NULLIF(btrim(COALESCE(participant->>'description', '')), '');

    IF volunteer_id IS NULL OR activity_type_id IS NULL OR committee_id IS NULL THEN
      RAISE EXCEPTION 'Participant, activity type, and committee are required';
    END IF;

    SELECT profile.branch_id
    INTO volunteer_branch
    FROM public.profiles profile
    WHERE profile.id = volunteer_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Volunteer profile not found';
    END IF;

    SELECT
      activity_type.branch_id,
      activity_type.committee_id,
      COALESCE(
        CASE WHEN wore_vest THEN activity_type.points_with_vest ELSE activity_type.points_without_vest END,
        activity_type.points
      )
    INTO activity_type_branch, activity_type_committee, points_to_award
    FROM public.activity_types activity_type
    WHERE activity_type.id = activity_type_id;

    IF NOT FOUND OR activity_type_committee IS DISTINCT FROM committee_id OR points_to_award IS NULL THEN
      RAISE EXCEPTION 'Invalid ethics activity type';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.committees committee
      WHERE committee.id = committee_id
        AND committee.branch_id IS NOT DISTINCT FROM activity_type_branch
    ) THEN
      RAISE EXCEPTION 'Activity type committee does not match its branch';
    END IF;

    IF NOT is_global_admin
      AND (
        volunteer_branch IS DISTINCT FROM requester_branch
        OR activity_type_branch IS DISTINCT FROM requester_branch
      ) THEN
      RAISE EXCEPTION 'Cross-branch ethics point awards are forbidden';
    END IF;

    INSERT INTO public.activity_submissions (
      volunteer_id,
      activity_type_id,
      committee_id,
      status,
      points_awarded,
      submitted_at,
      description,
      wore_vest,
      branch_id
    ) VALUES (
      volunteer_id,
      activity_type_id,
      committee_id,
      'approved'::public.submission_status,
      points_to_award,
      submitted_at,
      COALESCE(description, 'Ethics call participation'),
      wore_vest,
      volunteer_branch
    );
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.renew_ashbal_target()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  requester_id uuid := auth.uid();
  requester_branch uuid;
  is_global_admin boolean;
  updated_count integer;
BEGIN
  IF requester_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF public.is_read_only_executive() THEN
    RAISE EXCEPTION 'Forbidden: technical director account is read-only';
  END IF;

  SELECT branch_id
  INTO requester_branch
  FROM public.profiles
  WHERE id = requester_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = requester_id
      AND role::text = 'admin'
  )
  INTO is_global_admin;

  IF NOT is_global_admin
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = requester_id
        AND role::text = 'head_ashbal'
    ) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF NOT is_global_admin AND requester_branch IS NULL THEN
    RAISE EXCEPTION 'Requester branch is required';
  END IF;

  WITH updated_rows AS (
    UPDATE public.profiles
    SET ashbal_status = 'previous'
    WHERE is_ashbal = true
      AND ashbal_status = 'active'
      AND (is_global_admin OR branch_id = requester_branch)
    RETURNING 1
  )
  SELECT count(*) INTO updated_count FROM updated_rows;

  RETURN json_build_object(
    'success', true,
    'message', 'Target renewed successfully',
    'count', updated_count
  );
END;
$function$;
