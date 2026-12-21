-- Cadence — live_weekly_preview(): same builder as publish, role-scoped
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(7);

INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at) VALUES
  ('aaaaaaaa-1000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lp-ed@t.local', now()),
  ('aaaaaaaa-1000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lp-vw@t.local', now()),
  ('aaaaaaaa-1000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lp-off@t.local', now());
INSERT INTO public.profiles (id, email, full_name, role, viewer_tier, is_active) VALUES
  ('aaaaaaaa-1000-4000-8000-000000000001', 'lp-ed@t.local', 'LP Editor', 'editor', NULL, true),
  ('aaaaaaaa-1000-4000-8000-000000000002', 'lp-vw@t.local', 'LP Viewer', 'viewer', 'manager', true),
  ('aaaaaaaa-1000-4000-8000-000000000003', 'lp-off@t.local', 'LP Off', 'editor', NULL, false);
INSERT INTO public.workstreams (id, slug, name) VALUES ('bbbbbbbb-1000-4000-8000-000000000001', 't-lp', 'LP WS');
INSERT INTO public.tasks (workstream_id, title, status, visibility) VALUES
  ('bbbbbbbb-1000-4000-8000-000000000001', 'LP leadership task', 'todo', 'leadership_visible'),
  ('bbbbbbbb-1000-4000-8000-000000000001', 'LP SECRET internal task', 'todo', 'team_internal');

CREATE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
END $$;

SELECT pg_temp.as_user('aaaaaaaa-1000-4000-8000-000000000002');
SELECT ok((SELECT (public.live_weekly_preview()->'leadership')::text) ~ 'LP leadership task', 'viewer gets leadership items');
SELECT ok((SELECT public.live_weekly_preview()::text) !~ 'LP SECRET', 'viewer never receives internal items');
SELECT is((SELECT public.live_weekly_preview()->'internal'), 'null'::jsonb, 'viewer internal part is null');
SELECT is((SELECT public.live_weekly_preview()->'leadership'->>'week_key'), to_char((now() AT TIME ZONE 'Asia/Bangkok')::date, 'IYYY-"W"IW'), 'current Bangkok ISO week');
RESET ROLE;

SELECT pg_temp.as_user('aaaaaaaa-1000-4000-8000-000000000001');
SELECT ok((SELECT (public.live_weekly_preview()->'internal')::text) ~ 'LP SECRET internal task', 'editor gets the internal part separately');
RESET ROLE;

SELECT pg_temp.as_user('aaaaaaaa-1000-4000-8000-000000000003');
SELECT throws_ok($$SELECT public.live_weekly_preview()$$, '42501', NULL, 'deactivated user rejected');
RESET ROLE;

SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT public.live_weekly_preview()$$, '42501', NULL, 'anon has no EXECUTE');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
