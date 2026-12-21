-- Cadence — function EXECUTE privileges (T-01 hardening)
-- Supabase grants EXECUTE on new public functions to anon by default; "REVOKE ... FROM PUBLIC" alone does not remove it.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(4);

SELECT is(
  (SELECT array_agg(p.proname::text ORDER BY p.proname)
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND has_function_privilege('anon', p.oid, 'EXECUTE')),
  NULL,
  'T-01: anon has EXECUTE on no public function'
);

SELECT is(
  (SELECT array_agg(p.proname::text ORDER BY p.proname)
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND p.prorettype <> 'trigger'::regtype),
  ARRAY['can_viewer_access_target','clone_cycle','current_user_role','ensure_weekly_routine_run',
        'get_team_roster','is_deliverable_object_captured','live_weekly_preview','prepare_weekly_draft','publish_weekly_snapshot'],
  'authenticated may execute only the documented API functions (recompute_milestone_progress is internal)'
);

CREATE FUNCTION public.zz_probe_default_privileges() RETURNS int LANGUAGE sql AS 'SELECT 1';
SELECT ok(NOT has_function_privilege('anon', 'public.zz_probe_default_privileges()', 'EXECUTE'),
  'functions created later are not executable by anon (default privileges)');

-- Milestone auto-progress must still work for an editor after the revoke (trigger path runs as owner)
SELECT lives_ok($$
  DO $d$
  DECLARE v_ed uuid := gen_random_uuid(); v_ws uuid; v_ms uuid; v_p int;
  BEGIN
    INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at)
      VALUES (v_ed, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fp-ed@t.local', now());
    INSERT INTO public.profiles (id, email, full_name, role) VALUES (v_ed, 'fp-ed@t.local', 'FP Editor', 'editor');
    INSERT INTO public.workstreams (slug, name) VALUES ('t-fp', 'FP') RETURNING id INTO v_ws;
    INSERT INTO public.milestones (workstream_id, title) VALUES (v_ws, 'FP M') RETURNING id INTO v_ms;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_ed, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    INSERT INTO public.tasks (workstream_id, milestone_id, title, status) VALUES (v_ws, v_ms, 'FP task', 'done');
    RESET ROLE;
    SELECT progress_percent INTO v_p FROM public.milestones WHERE id = v_ms;
    IF v_p <> 100 THEN RAISE EXCEPTION 'expected 100, got %', v_p; END IF;
  END $d$;
$$, 'editor task write still recomputes milestone progress');

SELECT * FROM finish();
ROLLBACK;
