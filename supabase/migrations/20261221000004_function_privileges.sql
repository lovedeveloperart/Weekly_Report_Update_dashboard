-- ============================================================================
-- Cadence — Function EXECUTE hardening (T-01: anon has zero access)
-- Supabase grants EXECUTE on every new public function to anon and authenticated
-- through default privileges, so earlier "REVOKE ALL ... FROM PUBLIC" statements
-- left anon able to call every function (including SECURITY DEFINER
-- recompute_milestone_progress). Trigger functions need no EXECUTE grant to fire.
-- ============================================================================

-- 1. Future functions created by this role: no implicit EXECUTE for anon / PUBLIC
-- (PostgreSQL's built-in EXECUTE-to-PUBLIC default is global; a schema-scoped
--  ALTER DEFAULT PRIVILEGES cannot remove it, so revoke it globally as well.)
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;

-- 2. Existing functions: strip anon / PUBLIC everywhere
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;

-- 3. Internal helper: only reachable through the SECURITY DEFINER milestone-sync trigger
REVOKE EXECUTE ON FUNCTION public.recompute_milestone_progress(uuid) FROM authenticated;

-- 4. Documented API surface for signed-in users (idempotent re-grants)
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_team_roster() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_viewer_access_target(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_deliverable_object_captured(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_weekly_draft(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_weekly_snapshot(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clone_cycle(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_weekly_routine_run(uuid, text) TO authenticated;
