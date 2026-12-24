-- An editor/admin must be able to insert a deliverable object under a live workstream folder.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(3);

INSERT INTO auth.users (id, email) VALUES ('99000000-0000-4000-8000-000000000001', 'storage-editor@test.local');
INSERT INTO public.profiles (id, email, full_name, role, is_active)
VALUES ('99000000-0000-4000-8000-000000000001', 'storage-editor@test.local', 'Storage Editor', 'editor', true)
ON CONFLICT (id) DO UPDATE SET role = 'editor', is_active = true;
INSERT INTO public.workstreams (id, slug, name) VALUES ('99000000-0000-4000-8000-0000000000aa', 'storage-live', 'Storage Live');
INSERT INTO public.workstreams (id, slug, name, status) VALUES ('99000000-0000-4000-8000-0000000000bb', 'storage-archived', 'Storage Archived', 'archived');

SELECT set_config('request.jwt.claims', '{"sub":"99000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', '99000000-0000-4000-8000-0000000000aa/99000000-0000-4000-8000-000000000002.webp')$$,
  'editor uploads into an active workstream folder');
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', '99000000-0000-4000-8000-0000000000bb/99000000-0000-4000-8000-000000000003.webp')$$,
  '42501', NULL, 'archived workstream folder is rejected');
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('deliverables', '99000000-0000-4000-8000-0000000000cc/99000000-0000-4000-8000-000000000004.webp')$$,
  '42501', NULL, 'unknown workstream folder is rejected');

SELECT * FROM finish();
ROLLBACK;
