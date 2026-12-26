-- Nobody may call a public function before signing in, and internal helpers stay internal.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(3);

SELECT is_empty(
  $$SELECT p.proname FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege('anon', p.oid, 'EXECUTE')$$,
  'anon can execute no public function');

SELECT ok(NOT has_function_privilege('authenticated', 'public.recompute_milestone_progress(uuid)', 'EXECUTE'),
  'signed-in users cannot call the internal milestone helper');

SELECT ok(has_function_privilege('authenticated', 'public.current_user_role()', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.publish_weekly_snapshot(uuid)', 'EXECUTE'),
  'signed-in users keep the functions the app needs');

SELECT * FROM finish();
ROLLBACK;
