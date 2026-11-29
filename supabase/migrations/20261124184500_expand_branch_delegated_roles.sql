-- ============================================================================
-- EXPAND DELEGATED ROLES FOR BRANCH ROLE MANAGERS
-- - Allow branch_admin, head_hr, and supervisor to assign branch-level HR and
--   committee head roles (e.g. head_marketing, head_quran, head_events, etc.)
--   within their own branch while preserving protection against escalating to
--   global or branch-management roles (admin, executive, branch_admin,
--   head_hr, supervisor).
--
-- Rollback:
--   Restore public.is_delegated_role(public.app_role) to check only:
--   ('volunteer', 'committee_leader', 'marketing_member').
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.is_delegated_role(target_role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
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
$$;

COMMIT;
