-- The profile column-guard trigger calls voucht_internal_write().
-- That helper is intentionally not executable by API roles. Run this trigger
-- function as its owner so the helper stays private while the trigger can
-- still inspect the transaction-local internal-write flag.
CREATE OR REPLACE FUNCTION public.enforce_profile_column_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_claims TEXT := coalesce(current_setting('request.jwt.claims', true), '');
  v_role   TEXT;
BEGIN
  IF public.voucht_internal_write()
     OR v_claims = ''
     OR v_claims NOT LIKE '{%' THEN
    RETURN NEW;
  END IF;

  v_role := coalesce(nullif(v_claims::jsonb ->> 'role', ''), 'anon');

  IF v_role IN ('service_role', 'supabase_auth_admin', 'postgres') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.trust_score        := NULL;
    NEW.total_projects     := 0;
    NEW.completed_projects := 0;
    NEW.on_time_rate       := 0;
    NEW.ghost_rate         := 0;
    NEW.badge_tier         := 'none';
    NEW.plan               := 'free';
    NEW.plan_expires_at    := NULL;
    RETURN NEW;
  END IF;

  IF NEW.trust_score          IS DISTINCT FROM OLD.trust_score
     OR NEW.total_projects    IS DISTINCT FROM OLD.total_projects
     OR NEW.completed_projects IS DISTINCT FROM OLD.completed_projects
     OR NEW.on_time_rate      IS DISTINCT FROM OLD.on_time_rate
     OR NEW.ghost_rate        IS DISTINCT FROM OLD.ghost_rate
     OR NEW.badge_tier        IS DISTINCT FROM OLD.badge_tier
     OR NEW.plan              IS DISTINCT FROM OLD.plan
     OR NEW.plan_expires_at   IS DISTINCT FROM OLD.plan_expires_at THEN
    RAISE EXCEPTION 'Derived profile fields are calculated by Voucht and cannot be set directly.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger functions are invoked by PostgreSQL, not through PostgREST RPC.
-- Do not expose this function as an API callable.
REVOKE EXECUTE ON FUNCTION public.enforce_profile_column_rules()
FROM PUBLIC, anon, authenticated;
