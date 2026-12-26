-- A flagged comment and its action item are saved together or not at all.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(11);

INSERT INTO auth.users (id, email) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'cf-editor@example.local'),
  ('c0000000-0000-4000-8000-000000000002', 'cf-head@example.local'),
  ('c0000000-0000-4000-8000-000000000003', 'cf-nobody@example.local');
INSERT INTO public.profiles (id, email, full_name, role, viewer_tier, is_active) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'cf-editor@example.local', 'CF Editor', 'editor', NULL, true),
  ('c0000000-0000-4000-8000-000000000002', 'cf-head@example.local', 'CF Head', 'viewer', 'head_of_procurement', true);
INSERT INTO public.workstreams (id, slug, name)
  VALUES ('c0000000-0000-4000-8000-0000000000aa', 'cf-ws', 'CF Workstream');

CREATE FUNCTION pg_temp.act_as(p_user text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
CREATE FUNCTION pg_temp.add(p_body text, p_vis text, p_flag boolean, p_snapshot uuid DEFAULT NULL) RETURNS uuid LANGUAGE sql AS $$
  SELECT public.create_comment_with_followup('workstream', 'c0000000-0000-4000-8000-0000000000aa', p_body, p_vis, p_flag,
    'c0000000-0000-4000-8000-0000000000aa', p_snapshot);
$$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');

SELECT lives_ok($$SELECT pg_temp.add('cf flagged', 'leadership_visible', true)$$, 'editor flags a comment');
SELECT results_eq(
  $$SELECT a.title, a.raised_by_label, a.status FROM public.action_items a JOIN public.comments c ON c.id = a.source_comment_id WHERE c.body = 'cf flagged'$$,
  $$VALUES ('cf flagged', 'CF Editor', 'open')$$, 'its action item is linked and labelled');
SELECT lives_ok($$SELECT pg_temp.add('cf plain', 'team_internal', false)$$, 'editor adds an internal comment');
SELECT is((SELECT count(*)::int FROM public.action_items WHERE title = 'cf plain'), 0, 'an unflagged comment creates no action item');

SELECT throws_ok($$SELECT pg_temp.add('cf rollback', 'leadership_visible', true, 'c0000000-0000-4000-8000-00000000dead')$$,
  '23503', NULL, 'a failing action item fails the whole call');
SELECT is((SELECT count(*)::int FROM public.comments WHERE body = 'cf rollback'), 0, 'and leaves no orphan comment');
SELECT throws_ok($$SELECT pg_temp.add('cf leak', 'team_internal', true)$$, '23514', NULL, 'an internal comment cannot be flagged');

SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000002');
SELECT lives_ok($$SELECT pg_temp.add('cf viewer', 'team_internal', true)$$, 'viewer flags a comment');
SELECT results_eq(
  $$SELECT c.visibility, a.raised_by_label FROM public.action_items a JOIN public.comments c ON c.id = a.source_comment_id WHERE c.body = 'cf viewer'$$,
  $$VALUES ('leadership_visible', 'Head of Procurement')$$, 'viewer comments are always leadership_visible and labelled by tier');

SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000003');
SELECT throws_ok($$SELECT pg_temp.add('cf nobody', 'leadership_visible', false)$$, '42501', NULL, 'an account without a profile is refused');

RESET ROLE;
SELECT ok(NOT (SELECT prosecdef FROM pg_proc WHERE proname = 'create_comment_with_followup'), 'runs with the caller''s own rights, so RLS applies');

SELECT * FROM finish();
ROLLBACK;
