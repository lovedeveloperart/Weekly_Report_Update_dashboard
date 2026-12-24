-- A user with a verified TOTP factor gets nothing from the database until the session is aal2.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(13);

INSERT INTO auth.users (id, email) VALUES
  ('98000000-0000-4000-8000-000000000001', 'mfa-admin@test.local'),
  ('98000000-0000-4000-8000-000000000002', 'mfa-unverified@test.local');
INSERT INTO public.profiles (id, email, full_name, role, is_active) VALUES
  ('98000000-0000-4000-8000-000000000001', 'mfa-admin@test.local', 'MFA Admin', 'admin', true),
  ('98000000-0000-4000-8000-000000000002', 'mfa-unverified@test.local', 'Half Enrolled', 'editor', true)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, is_active = true;
INSERT INTO auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) VALUES
  (gen_random_uuid(), '98000000-0000-4000-8000-000000000001', 'phone', 'totp', 'verified', now(), now(), 'x'),
  (gen_random_uuid(), '98000000-0000-4000-8000-000000000002', 'phone', 'totp', 'unverified', now(), now(), 'y');
INSERT INTO public.workstreams (id, slug, name) VALUES ('98000000-0000-4000-8000-0000000000aa', 'mfa-ws', 'MFA WS');

SET LOCAL ROLE authenticated;

-- Password only (aal1) with a verified factor
SELECT set_config('request.jwt.claims', '{"sub":"98000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
SELECT is((SELECT count(*)::int FROM public.workstreams), 0, 'aal1: cannot read workstreams');
SELECT is((SELECT count(*)::int FROM public.profiles), 0, 'aal1: cannot read profiles, not even its own');
SELECT is((SELECT count(*)::int FROM public.get_team_roster()), 0, 'aal1: team roster is empty');
SELECT is(public.can_viewer_access_target('workstream', '98000000-0000-4000-8000-0000000000aa'), false, 'aal1: cannot probe records');
SELECT throws_ok($$SELECT public.prepare_weekly_draft(NULL)$$, '42501', NULL, 'aal1: RPC is forbidden');
SELECT throws_ok($$INSERT INTO public.workstreams (slug, name) VALUES ('mfa-x', 'X')$$, '42501', NULL, 'aal1: cannot insert');
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', '98000000-0000-4000-8000-0000000000aa/98000000-0000-4000-8000-000000000003.webp')$$,
  '42501', NULL, 'aal1: cannot upload');

-- A token without any aal claim is treated as aal1
SELECT set_config('request.jwt.claims', '{"sub":"98000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT is((SELECT count(*)::int FROM public.workstreams), 0, 'missing aal claim: denied');

-- Second factor completed
SELECT set_config('request.jwt.claims', '{"sub":"98000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
SELECT ok((SELECT count(*) FROM public.workstreams) > 0, 'aal2: reads workstreams');
SELECT is((SELECT count(*)::int FROM public.profiles WHERE id = auth.uid()), 1, 'aal2: reads own profile');
SELECT lives_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', '98000000-0000-4000-8000-0000000000aa/98000000-0000-4000-8000-000000000004.webp')$$,
  'aal2: uploads');

-- Users who never finished enrolling keep working with password only
SELECT set_config('request.jwt.claims', '{"sub":"98000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
SELECT ok((SELECT count(*) FROM public.workstreams) > 0, 'unverified factor: not locked out');
SELECT is((SELECT count(*)::int FROM public.profiles WHERE id = auth.uid()), 1, 'unverified factor: reads own profile');

SELECT * FROM finish();
ROLLBACK;
