-- Enable monthly pre-scheduling for caravans:
-- 1. Allow name, type, and location to be NULL when a caravan is pre-scheduled in advance.
-- 2. Track lifecycle status ('scheduled' | 'completed' | 'cancelled') with optional
--    cancellation_reason, cancelled_at, and completed_at timestamps.
-- 3. Default existing rows to 'completed' to preserve backward compatibility.
-- 4. Index scheduled caravans by (branch_id, date) for fast overdue/unrecorded lookups.
-- 5. Guard participant triggers against NULL caravan name.

ALTER TABLE public.caravans
  ALTER COLUMN name DROP NOT NULL,
  ALTER COLUMN type DROP NOT NULL,
  ALTER COLUMN location DROP NOT NULL;

ALTER TABLE public.caravans
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS completed_at timestamp with time zone;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.caravans'::regclass
      AND conname = 'caravans_status_check'
  ) THEN
    ALTER TABLE public.caravans
      ADD CONSTRAINT caravans_status_check
      CHECK (status IN ('scheduled', 'completed', 'cancelled'));
  END IF;
END;
$$;

UPDATE public.caravans
SET completed_at = COALESCE(completed_at, updated_at, created_at, now())
WHERE status = 'completed'
  AND completed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_caravans_scheduled_branch_date
  ON public.caravans (branch_id, date)
  WHERE status = 'scheduled';

CREATE OR REPLACE FUNCTION public.log_volunteer_caravan_participation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_type_id UUID;
  v_comm_id UUID;
  v_cname TEXT;
  v_cdate DATE;
  v_label TEXT;
BEGIN
  IF NEW.is_volunteer = TRUE AND NEW.volunteer_id IS NOT NULL THEN
    SELECT id, committee_id INTO v_type_id, v_comm_id
    FROM public.activity_types
    WHERE LOWER(name) = 'caravan'
    LIMIT 1;

    IF v_comm_id IS NULL THEN
      SELECT committee_id INTO v_comm_id
      FROM public.profiles
      WHERE id = NEW.volunteer_id;
    END IF;

    SELECT name, date INTO v_cname, v_cdate
    FROM public.caravans
    WHERE id = NEW.caravan_id;

    v_label := COALESCE(
      NULLIF(BTRIM(v_cname), ''),
      CASE WHEN v_cdate IS NOT NULL THEN to_char(v_cdate, 'YYYY-MM-DD') ELSE 'قافلة' END
    );

    INSERT INTO public.activity_submissions (
      participant_type,
      volunteer_id,
      activity_type_id,
      committee_id,
      description,
      status,
      points_awarded,
      wore_vest,
      submitted_at
    ) VALUES (
      'volunteer',
      NEW.volunteer_id,
      v_type_id,
      v_comm_id,
      'قافلة: ' || v_label,
      'approved',
      5,
      NEW.wore_vest,
      NOW()
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_guest_caravan_participation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_type_id UUID;
  v_comm_id UUID;
  v_cname TEXT;
  v_cdate DATE;
  v_label TEXT;
BEGIN
  IF NEW.is_volunteer = FALSE THEN
    SELECT id, committee_id INTO v_type_id, v_comm_id
    FROM public.activity_types
    WHERE LOWER(name) = 'caravan'
    LIMIT 1;

    SELECT name, date INTO v_cname, v_cdate
    FROM public.caravans
    WHERE id = NEW.caravan_id;

    v_label := COALESCE(
      NULLIF(BTRIM(v_cname), ''),
      CASE WHEN v_cdate IS NOT NULL THEN to_char(v_cdate, 'YYYY-MM-DD') ELSE 'قافلة' END
    );

    INSERT INTO public.activity_submissions (
      participant_type,
      volunteer_id,
      guest_name,
      guest_phone,
      activity_type_id,
      committee_id,
      description,
      status,
      points_awarded,
      submitted_at
    ) VALUES (
      'guest',
      NULL,
      NEW.name,
      NEW.phone,
      v_type_id,
      v_comm_id,
      'ضيف في قافلة: ' || v_label,
      'approved',
      0,
      NOW()
    );
  END IF;
  RETURN NEW;
END;
$function$;
