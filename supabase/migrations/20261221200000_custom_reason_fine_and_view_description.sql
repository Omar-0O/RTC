-- Add requires_description flag to fine_types, seed 10 EGP custom-reason fine per branch,
-- update provision_branch_defaults to copy requires_description, and expose vf.description
-- in public.volunteer_fines_view (security_invoker = true).

ALTER TABLE public.fine_types
  ADD COLUMN IF NOT EXISTS requires_description boolean NOT NULL DEFAULT false;

INSERT INTO public.fine_types (
  name,
  name_ar,
  amount,
  default_points,
  requires_description,
  created_by,
  branch_id
)
SELECT
  'Custom Fine (With Explanation)',
  'غرامة (مع الشرح في الوصف)',
  10,
  0,
  true,
  NULL,
  b.id
FROM public.branches b
WHERE NOT EXISTS (
  SELECT 1
  FROM public.fine_types existing
  WHERE existing.branch_id = b.id
    AND (
      existing.requires_description = true
      OR existing.name_ar LIKE '%مع الشرح في الوصف%'
      OR lower(existing.name) = lower('Custom Fine (With Explanation)')
    )
);

CREATE OR REPLACE FUNCTION public.provision_branch_defaults(
  p_target_branch_id uuid,
  p_template_branch_id uuid DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_template_id uuid;
  v_target_name_ar text;
  v_committees_added integer := 0;
  v_activity_types_added integer := 0;
  v_links_added integer := 0;
  v_fine_types_added integer := 0;
  v_badges_added integer := 0;
  v_root_meta_added integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_global_admin() THEN
    RAISE EXCEPTION 'Forbidden: global admin access required';
  END IF;

  IF p_target_branch_id IS NULL THEN
    RAISE EXCEPTION 'Target branch ID is required';
  END IF;

  SELECT name_ar INTO v_target_name_ar
  FROM public.branches
  WHERE id = p_target_branch_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target branch % does not exist', p_target_branch_id;
  END IF;

  v_template_id := COALESCE(p_template_branch_id, public.get_default_branch_id());
  IF v_template_id IS NULL THEN
    RAISE EXCEPTION 'Template branch could not be resolved';
  END IF;

  IF p_target_branch_id = v_template_id THEN
    RETURN jsonb_build_object(
      'skipped', true,
      'reason', 'target_equals_template',
      'target_branch_id', p_target_branch_id
    );
  END IF;

  -- 1. Provision standard committees (idempotent by lower(name))
  WITH ins AS (
    INSERT INTO public.committees (
      name,
      name_ar,
      description,
      description_ar,
      color,
      committee_type,
      branch_id
    )
    SELECT
      c.name,
      c.name_ar,
      c.description,
      c.description_ar,
      c.color,
      c.committee_type,
      p_target_branch_id
    FROM public.committees c
    WHERE c.branch_id = v_template_id
      AND NOT EXISTS (
        SELECT 1 FROM public.committees existing
        WHERE existing.branch_id = p_target_branch_id
          AND lower(existing.name) = lower(c.name)
      )
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_committees_added FROM ins;

  -- 2. Provision activity_types, remapping optional primary committee_id by committee name
  WITH ins AS (
    INSERT INTO public.activity_types (
      name,
      name_ar,
      description,
      description_ar,
      points,
      mode,
      committee_id,
      points_with_vest,
      points_without_vest,
      branch_id
    )
    SELECT
      a.name,
      a.name_ar,
      a.description,
      a.description_ar,
      a.points,
      a.mode,
      target_comm.id,
      a.points_with_vest,
      a.points_without_vest,
      p_target_branch_id
    FROM public.activity_types a
    LEFT JOIN public.committees src_comm ON src_comm.id = a.committee_id
    LEFT JOIN public.committees target_comm
      ON target_comm.branch_id = p_target_branch_id
     AND lower(target_comm.name) = lower(src_comm.name)
    WHERE a.branch_id = v_template_id
      AND NOT EXISTS (
        SELECT 1 FROM public.activity_types existing
        WHERE existing.branch_id = p_target_branch_id
          AND lower(existing.name) = lower(a.name)
      )
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_activity_types_added FROM ins;

  -- 3. Provision activity_type_committees junction links mapped by (lower(activity_type.name), lower(committee.name))
  WITH ins AS (
    INSERT INTO public.activity_type_committees (
      activity_type_id,
      committee_id
    )
    SELECT DISTINCT
      target_at.id,
      target_c.id
    FROM public.activity_type_committees src_link
    JOIN public.activity_types src_at
      ON src_at.id = src_link.activity_type_id
     AND src_at.branch_id = v_template_id
    JOIN public.committees src_c
      ON src_c.id = src_link.committee_id
     AND src_c.branch_id = v_template_id
    JOIN public.activity_types target_at
      ON target_at.branch_id = p_target_branch_id
     AND lower(target_at.name) = lower(src_at.name)
    JOIN public.committees target_c
      ON target_c.branch_id = p_target_branch_id
     AND lower(target_c.name) = lower(src_c.name)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.activity_type_committees existing_link
      WHERE existing_link.activity_type_id = target_at.id
        AND existing_link.committee_id = target_c.id
    )
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_links_added FROM ins;

  -- 4. Provision fine_types (excluding created_by so no template user FK is copied)
  WITH ins AS (
    INSERT INTO public.fine_types (
      name,
      name_ar,
      amount,
      default_points,
      requires_description,
      created_by,
      branch_id
    )
    SELECT
      ft.name,
      ft.name_ar,
      ft.amount,
      ft.default_points,
      COALESCE(ft.requires_description, false),
      NULL,
      p_target_branch_id
    FROM public.fine_types ft
    WHERE ft.branch_id = v_template_id
      AND NOT EXISTS (
        SELECT 1 FROM public.fine_types existing
        WHERE existing.branch_id = p_target_branch_id
          AND lower(existing.name) = lower(ft.name)
      )
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_fine_types_added FROM ins;

  -- 5. Provision badges
  WITH ins AS (
    INSERT INTO public.badges (
      name,
      name_ar,
      description,
      description_ar,
      icon,
      color,
      points_required,
      activities_required,
      auto_award,
      months_required,
      caravans_required,
      branch_id
    )
    SELECT
      b.name,
      b.name_ar,
      b.description,
      b.description_ar,
      b.icon,
      b.color,
      b.points_required,
      b.activities_required,
      b.auto_award,
      b.months_required,
      b.caravans_required,
      p_target_branch_id
    FROM public.badges b
    WHERE b.branch_id = v_template_id
      AND NOT EXISTS (
        SELECT 1 FROM public.badges existing
        WHERE existing.branch_id = p_target_branch_id
          AND lower(existing.name) = lower(b.name)
      )
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_badges_added FROM ins;

  -- 6. Provision activity_structure_root_meta (without copying template team image)
  WITH ins AS (
    INSERT INTO public.activity_structure_root_meta (
      branch_id,
      title,
      description,
      team_image_url
    )
    SELECT
      p_target_branch_id,
      'هيكلة نشاط RTC — فرع ' || COALESCE(v_target_name_ar, ''),
      rm.description,
      NULL
    FROM public.activity_structure_root_meta rm
    WHERE rm.branch_id = v_template_id
      AND NOT EXISTS (
        SELECT 1 FROM public.activity_structure_root_meta existing
        WHERE existing.branch_id = p_target_branch_id
      )
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_root_meta_added FROM ins;

  RETURN jsonb_build_object(
    'success', true,
    'target_branch_id', p_target_branch_id,
    'template_branch_id', v_template_id,
    'committees_added', v_committees_added,
    'activity_types_added', v_activity_types_added,
    'links_added', v_links_added,
    'fine_types_added', v_fine_types_added,
    'badges_added', v_badges_added,
    'root_meta_added', v_root_meta_added
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.provision_branch_defaults(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.provision_branch_defaults(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE VIEW public.volunteer_fines_view
WITH (security_invoker = true) AS
SELECT
  vf.volunteer_id,
  'manual'::text AS source_type,
  vf.id AS source_id,
  ft.name AS source_name,
  ft.name_ar AS source_name_ar,
  vf.created_at,
  vf.amount,
  COALESCE(vf.is_paid, false) AS is_paid,
  p.full_name AS reviewed_by_name,
  p.full_name_ar AS reviewed_by_name_ar,
  vf.branch_id,
  vf.description
FROM public.volunteer_fines vf
JOIN public.fine_types ft ON vf.fine_type_id = ft.id
LEFT JOIN public.profiles p ON vf.created_by = p.id;
