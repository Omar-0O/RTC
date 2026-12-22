-- Service-role-only secret store in non-exposed `private` schema, used as fallback when
-- Supabase Edge Function secrets UI is temporarily paused. Never readable by anon or authenticated.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;

CREATE TABLE IF NOT EXISTS private.internal_secrets (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE private.internal_secrets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.internal_secrets TO service_role;

CREATE OR REPLACE FUNCTION public.get_internal_secret(p_key text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'private', 'pg_temp'
AS $function$
  SELECT s.value
  FROM private.internal_secrets s
  WHERE s.key = p_key;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_internal_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_internal_secret(text) TO service_role;
