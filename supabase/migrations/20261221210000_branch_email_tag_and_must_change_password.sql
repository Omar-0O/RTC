-- Per-branch email tag (the part after "@") used for every account created in that branch,
-- plus a flag forcing a password change on first login (used by auto-created branch admins).

ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS email_tag text;

UPDATE public.branches SET email_tag = 'mohandseen.org' WHERE email_tag IS NULL AND lower(code) = 'ma';
UPDATE public.branches SET email_tag = 'faisal.org'     WHERE email_tag IS NULL AND lower(code) = 'fs';
UPDATE public.branches SET email_tag = 'nasrcity.org'   WHERE email_tag IS NULL AND lower(code) = 'nc';

-- Any other branch (if one exists) gets a safe fallback derived from its code
UPDATE public.branches
SET email_tag = lower(regexp_replace(code, '[^a-zA-Z0-9]', '', 'g')) || '.org'
WHERE email_tag IS NULL AND code IS NOT NULL;

ALTER TABLE public.branches
  ALTER COLUMN code SET NOT NULL,
  ALTER COLUMN email_tag SET NOT NULL;

ALTER TABLE public.branches
  DROP CONSTRAINT IF EXISTS branches_email_tag_format_chk;
ALTER TABLE public.branches
  ADD CONSTRAINT branches_email_tag_format_chk
  CHECK (
    email_tag = lower(email_tag)
    AND email_tag ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
  );

CREATE UNIQUE INDEX IF NOT EXISTS branches_email_tag_lower_uidx
  ON public.branches (lower(email_tag));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
