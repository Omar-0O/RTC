-- Align public.update_user_password() with public.is_delegated_role()
-- (all 12 branch-delegated roles) while preserving protection for admin,
-- executive, branch_admin, head_hr, and supervisor and keeping lower-tier
-- roles (head_ashbal, head_quran, committee_leader) scoped strictly to
-- non-leadership accounts (volunteer, marketing_member).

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
