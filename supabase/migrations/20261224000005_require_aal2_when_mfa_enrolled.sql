-- Enforce two-factor sign-in in the database, not only in the web app.
-- Rule: once a user has a VERIFIED factor, their JWT must be aal2. Users without one are
-- unaffected, so 2FA stays optional per account.

-- 1. The rule. SECURITY DEFINER because authenticated users cannot read auth.mfa_factors.
CREATE OR REPLACE FUNCTION public.mfa_satisfied()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors f
        WHERE f.user_id = auth.uid() AND f.status = 'verified'
      );
$$;

REVOKE ALL ON FUNCTION public.mfa_satisfied() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mfa_satisfied() TO authenticated;

-- 2. Nearly every policy and RPC asks for the role, so no role means no access.
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND is_active = true
    AND public.mfa_satisfied();
$$;

-- 3. The two paths that do not go through current_user_role().
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) AND is_active = true AND (SELECT public.mfa_satisfied()));

CREATE OR REPLACE FUNCTION public.can_viewer_access_target(p_target_type text, p_target_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.mfa_satisfied() AND CASE p_target_type
    WHEN 'snapshot'    THEN EXISTS (SELECT 1 FROM public.weekly_snapshots WHERE id = p_target_id AND status = 'published')
    WHEN 'workstream'  THEN EXISTS (SELECT 1 FROM public.workstreams WHERE id = p_target_id)
    WHEN 'task'        THEN EXISTS (SELECT 1 FROM public.tasks WHERE id = p_target_id AND visibility = 'leadership_visible')
    WHEN 'issue'       THEN EXISTS (SELECT 1 FROM public.issues WHERE id = p_target_id AND visibility = 'leadership_visible')
    WHEN 'deliverable' THEN EXISTS (SELECT 1 FROM public.deliverables WHERE id = p_target_id AND visibility = 'leadership_visible')
    ELSE false
  END;
$$;
