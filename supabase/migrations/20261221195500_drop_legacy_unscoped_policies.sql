-- Migration 3D: Drop legacy un-scoped permissive policies that bypassed branch isolation
-- via Postgres OR semantics, and scope profiles_select & roles_select by branch.

-- 1. Drop legacy "Manage ... for heads" policies on tables that already have branch-scoped policies
DROP POLICY IF EXISTS "Manage caravans for heads" ON public.caravans;
DROP POLICY IF EXISTS "Manage courses for heads" ON public.courses;
DROP POLICY IF EXISTS "Manage events for heads" ON public.events;
DROP POLICY IF EXISTS "Manage trainers for heads" ON public.trainers;

-- 2. Drop legacy "Privileged users ... fines" policies (vfi_* policies already enforce branch isolation)
DROP POLICY IF EXISTS "Privileged users can create fines" ON public.volunteer_fines;
DROP POLICY IF EXISTS "Privileged users can delete fines" ON public.volunteer_fines;
DROP POLICY IF EXISTS "Privileged users can update fines" ON public.volunteer_fines;
DROP POLICY IF EXISTS "Privileged users can view all fines" ON public.volunteer_fines;

-- 3. Scope profiles_select by branch (always allow reading own profile; global admins see all)
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_admin_or_exec())
    OR branch_id = (SELECT public.get_my_branch_id())
  );

-- 4. Scope user_roles roles_select by branch (always allow reading own role; global admins see all)
DROP POLICY IF EXISTS "roles_select" ON public.user_roles;
CREATE POLICY "roles_select" ON public.user_roles
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_roles.user_id
        AND p.branch_id = (SELECT public.get_my_branch_id())
    )
  );
