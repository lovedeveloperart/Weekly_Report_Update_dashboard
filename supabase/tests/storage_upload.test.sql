-- Cadence — Storage upload RLS as a real signed-in editor (not postgres).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(5);

INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'su-ed@t.local', now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'su-vw@t.local', now());
INSERT INTO public.profiles (id, email, full_name, role, viewer_tier) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'su-ed@t.local', 'SU Editor', 'editor', NULL),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'su-vw@t.local', 'SU Viewer', 'viewer', 'manager');
INSERT INTO public.workstreams (id, slug, name, status) VALUES
  ('bbbbbbbb-0000-4000-8000-000000000001', 't-su-active', 'Active WS', 'active'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 't-su-arch', 'Archived WS', 'archived');

CREATE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
END $$;

SELECT pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
SELECT lives_ok($$
  INSERT INTO storage.objects (bucket_id, name, owner_id)
  VALUES ('deliverables', 'bbbbbbbb-0000-4000-8000-000000000001/cccccccc-0000-4000-8000-000000000001.webp', 'aaaaaaaa-0000-4000-8000-000000000001')
$$, 'editor can upload {workstream_id}/{uuid}.webp into an active workstream folder');
SELECT throws_ok($$
  INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', 'bbbbbbbb-0000-4000-8000-000000000002/cccccccc-0000-4000-8000-000000000002.webp')
$$, '42501', NULL, 'editor cannot upload into an archived workstream folder');
SELECT throws_ok($$
  INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', 'bbbbbbbb-0000-4000-8000-000000000001/cccccccc-0000-4000-8000-000000000003.svg')
$$, '42501', NULL, 'SVG / non-grammar paths are rejected');
SELECT throws_ok($$
  INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', 'dddddddd-0000-4000-8000-000000000009/cccccccc-0000-4000-8000-000000000004.webp')
$$, '42501', NULL, 'unknown workstream folder is rejected');
RESET ROLE;

SELECT pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
SELECT throws_ok($$
  INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', 'bbbbbbbb-0000-4000-8000-000000000001/cccccccc-0000-4000-8000-000000000005.webp')
$$, '42501', NULL, 'viewer cannot upload');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
