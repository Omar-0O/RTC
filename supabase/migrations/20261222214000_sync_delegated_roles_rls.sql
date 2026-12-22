-- Align public.is_delegated_role() and user_roles branch delegated RLS policies
-- with BRANCH_DELEGATED_ROLES (src/utils/roles.ts) and DELEGATED_TARGET_ROLES (create-user).
-- Allows branch_admin, head_hr, and supervisor to assign/update/revoke all 12 delegated
-- branch roles within their own branch while keeping admin, executive, branch_admin,
-- head_hr, and supervisor strictly protected.

CREATE OR REPLACE FUNCTION public.is_delegated_role(target_role public.app_role)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
  SELECT target_role::text IN (
    'volunteer',
    'committee_leader',
    'marketing_member',
    'hr',
    'head_production',
    'head_fourth_year',
    'head_caravans',
    'head_events',
    'head_ethics',
    'head_quran',
    'head_marketing',
    'head_ashbal'
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_branch_role_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = (SELECT auth.uid())
      AND role::text IN ('branch_admin', 'head_hr', 'supervisor')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_same_branch_target(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles target
    WHERE target.id = target_user_id
      AND target.branch_id = public.get_my_branch_id()
      AND target.branch_id IS NOT NULL
  );
$function$;

DROP POLICY IF EXISTS "roles_insert_branch_delegated" ON public.user_roles;
CREATE POLICY "roles_insert_branch_delegated"
  ON public.user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT public.is_branch_role_manager())
    AND user_id <> (SELECT auth.uid())
    AND public.is_same_branch_target(user_id)
    AND NOT public.target_is_admin_or_exec(user_id)
    AND public.is_delegated_role(role)
  );

DROP POLICY IF EXISTS "roles_update_branch_delegated" ON public.user_roles;
CREATE POLICY "roles_update_branch_delegated"
  ON public.user_roles
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.is_branch_role_manager())
    AND user_id <> (SELECT auth.uid())
    AND public.is_same_branch_target(user_id)
    AND NOT public.target_is_admin_or_exec(user_id)
    AND public.is_delegated_role(role)
  )
  WITH CHECK (
    (SELECT public.is_branch_role_manager())
    AND user_id <> (SELECT auth.uid())
    AND public.is_same_branch_target(user_id)
    AND NOT public.target_is_admin_or_exec(user_id)
    AND public.is_delegated_role(role)
  );

DROP POLICY IF EXISTS "roles_delete_branch_delegated" ON public.user_roles;
CREATE POLICY "roles_delete_branch_delegated"
  ON public.user_roles
  FOR DELETE
  TO authenticated
  USING (
    (SELECT public.is_branch_role_manager())
    AND user_id <> (SELECT auth.uid())
    AND public.is_same_branch_target(user_id)
    AND NOT public.target_is_admin_or_exec(user_id)
    AND public.is_delegated_role(role)
  );
