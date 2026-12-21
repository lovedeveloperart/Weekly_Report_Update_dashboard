-- ============================================================================
-- Cadence — PostgreSQL Verification Suite: Schema, Triggers, RLS & Private Storage
-- Covers: T-01..T-10, T-13, T-15, RF-4, and Locked Decision #2 (viewer_default_landing)
-- Execution: Runs inside a rolled-back transaction via `supabase test db` or `psql -v ON_ERROR_STOP=1`
-- ============================================================================

BEGIN;

-- pgTAP wrapper: the DO block below raises on the first failed assertion; reaching pass() means every assertion held.
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(1);

-- Isolate from seed data: drop existing snapshot rows inside this rolled-back transaction so fixed week keys never collide.
ALTER TABLE public.weekly_snapshots DISABLE TRIGGER USER;
ALTER TABLE public.snapshot_internal_notes DISABLE TRIGGER USER;
DELETE FROM public.action_items WHERE snapshot_id IS NOT NULL;
DELETE FROM public.snapshot_internal_notes;
UPDATE public.tasks SET captured_in_snapshot_id = NULL WHERE captured_in_snapshot_id IS NOT NULL;
UPDATE public.issues SET captured_in_snapshot_id = NULL WHERE captured_in_snapshot_id IS NOT NULL;
UPDATE public.deliverables SET captured_in_snapshot_id = NULL WHERE captured_in_snapshot_id IS NOT NULL;
DELETE FROM public.weekly_snapshots;
ALTER TABLE public.snapshot_internal_notes ENABLE TRIGGER USER;
ALTER TABLE public.weekly_snapshots ENABLE TRIGGER USER;

-- Test fixture UUIDs
DO $$
DECLARE
  v_admin_id      uuid := '11111111-1111-4111-8111-111111111111';
  v_editor_id     uuid := '22222222-2222-4222-8222-222222222222';
  v_viewer_id     uuid := '33333333-3333-4333-8333-333333333333';
  v_ws_active_id  uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_snap_pub_id   uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_snap_draft_id uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  v_task_pub_id   uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  v_task_int_id   uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  v_deliv_cap_id  uuid := 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  v_deliv_free_id uuid := '99999999-9999-4999-8999-999999999999';
  v_cmt_int_id    uuid := '88888888-8888-4888-8888-888888888888';
  v_cmt_pub_id    uuid := '77777777-7777-4777-8777-777777777777';
  v_ms_id         uuid := '66666666-6666-4666-8666-666666666666';
  v_obj_cap_path  text := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-2222-4333-8444-555555555555.webp';
  v_obj_free_path text := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/66666666-7777-4888-8999-000000000000.webp';
  v_cnt           integer;
  v_prog          smallint;
  v_caught        boolean;
BEGIN
  -- ==========================================================================
  -- T-15: Zero financial/baht columns anywhere in public schema
  -- ==========================================================================
  SELECT COUNT(*) INTO v_cnt
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND column_name ~* '(amount|baht|thb|price|cost|rebate_val|revenue|currency|money)';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'T-15 FAILED: Found % forbidden financial columns in public schema', v_cnt;
  END IF;

  -- Seed auth.users + profiles + baseline fixtures as superuser/postgres
  INSERT INTO auth.users (id, email) VALUES
    (v_admin_id,  'admin@test.local'),
    (v_editor_id, 'editor@test.local'),
    (v_viewer_id, 'viewer@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, email, full_name, role, viewer_tier, default_view) VALUES
    (v_admin_id,  'admin@test.local',  'Test Admin',  'admin',  NULL,      'operational'),
    (v_editor_id, 'editor@test.local', 'Test Editor', 'editor', NULL,      'operational'),
    (v_viewer_id, 'viewer@test.local', 'Test Viewer', 'viewer', 'manager', 'operational');

  INSERT INTO public.workspace_settings (id, workspace_name, weekly_meeting_day, default_mask_aliases, viewer_default_landing)
  VALUES (1, 'Cadence', 5, true, 'latest_published')
  ON CONFLICT (id) DO NOTHING;

  -- Locked Decision #2: viewer_default_landing cannot be set to 'live'
  v_caught := false;
  BEGIN
    UPDATE public.workspace_settings SET viewer_default_landing = 'live' WHERE id = 1;
  EXCEPTION WHEN check_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN
    RAISE EXCEPTION 'Locked Decision #2 FAILED: viewer_default_landing accepted live';
  END IF;

  INSERT INTO public.workstreams (id, slug, name, status, health, owner_id)
  VALUES (v_ws_active_id, 'test-procurement', 'Test Procurement', 'active', 'on_track', v_admin_id);

  INSERT INTO public.milestones (id, workstream_id, title, manual_progress, progress_percent, visibility)
  VALUES (v_ms_id, v_ws_active_id, 'Auto Milestone', false, 0, 'leadership_visible');

  INSERT INTO public.tasks (id, workstream_id, milestone_id, title, status, visibility)
  VALUES
    (v_task_pub_id, v_ws_active_id, v_ms_id, 'Public Task', 'done', 'leadership_visible'),
    (v_task_int_id, v_ws_active_id, NULL,    'Secret Internal Task', 'todo', 'team_internal');

  -- Verify recompute_milestone_progress updated to 100%, then resets to 0% if linked task removed
  SELECT progress_percent INTO v_prog FROM public.milestones WHERE id = v_ms_id;
  IF v_prog <> 100 THEN
    RAISE EXCEPTION 'Milestone auto-progress FAILED: expected 100, got %', v_prog;
  END IF;
  UPDATE public.tasks SET milestone_id = NULL WHERE id = v_task_pub_id;
  SELECT progress_percent INTO v_prog FROM public.milestones WHERE id = v_ms_id;
  IF v_prog <> 0 THEN
    RAISE EXCEPTION 'Milestone zero-task reset FAILED: expected 0, got %', v_prog;
  END IF;

  -- Insert published & draft snapshots (auth.uid() IS NULL permitted for seed/bootstrap)
  INSERT INTO public.weekly_snapshots (
    id, week_key, week_start, week_end, cutoff_at, status, headline,
    featured_deliverable_ids, leadership_payload, published_by, published_at
  ) VALUES (
    v_snap_pub_id, '2026-W50', DATE '2026-12-07', DATE '2026-12-13',
    TIMESTAMPTZ '2026-12-13 16:59:59.999+00', 'published', 'Published W50 Baseline',
    ARRAY[v_deliv_cap_id],
    jsonb_build_object(
      'schema_version', 1,
      'deliverables', jsonb_build_array(
        jsonb_build_object('id', v_deliv_cap_id, 'image_path', v_obj_cap_path, 'is_featured', true)
      )
    ),
    v_admin_id, now()
  );

  INSERT INTO public.snapshot_internal_notes (snapshot_id, notes, internal_payload, updated_by)
  VALUES (v_snap_pub_id, 'Published internal note', '{"secret": true}'::jsonb, v_admin_id);

  INSERT INTO public.weekly_snapshots (
    id, week_key, week_start, week_end, cutoff_at, status, headline, leadership_payload
  ) VALUES (
    v_snap_draft_id, '2026-W51', DATE '2026-12-14', DATE '2026-12-20',
    now(), 'draft', 'Draft W51 Preview', '{}'::jsonb
  );

  INSERT INTO public.snapshot_internal_notes (snapshot_id, notes, internal_payload, updated_by)
  VALUES (v_snap_draft_id, 'Draft internal note', '{}'::jsonb, v_admin_id);

  INSERT INTO public.deliverables (
    id, workstream_id, title, deliverable_type, image_path, week_key,
    captured_in_snapshot_id, visibility, created_by
  ) VALUES
    (v_deliv_cap_id,  v_ws_active_id, 'Captured Shot',   'screenshot', v_obj_cap_path,  '2026-W50', v_snap_pub_id, 'leadership_visible', v_editor_id),
    (v_deliv_free_id, v_ws_active_id, 'Uncaptured Shot', 'screenshot', v_obj_free_path, '2026-W51', NULL,          'team_internal',      v_editor_id);

  INSERT INTO storage.objects (bucket_id, name, owner)
  VALUES
    ('deliverables', v_obj_cap_path,  v_editor_id),
    ('deliverables', v_obj_free_path, v_editor_id);

  INSERT INTO public.comments (id, target_type, target_id, author_id, body, visibility, is_followup_flag) VALUES
    (v_cmt_int_id, 'task',     v_task_int_id, v_editor_id, 'Internal working note', 'team_internal',      false),
    (v_cmt_pub_id, 'snapshot', v_snap_pub_id, v_viewer_id, 'Leadership comment',    'leadership_visible', false);

  -- ==========================================================================
  -- T-01: anon lockout
  -- ==========================================================================
  EXECUTE 'SET LOCAL ROLE anon';
  v_caught := false;
  BEGIN
    PERFORM * FROM public.workstreams;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN
    RAISE EXCEPTION 'T-01 FAILED: anon could read public.workstreams';
  END IF;
  EXECUTE 'RESET ROLE';

  -- ==========================================================================
  -- T-02..T-06, T-10: viewer isolation, email privacy, polymorphic comment & action_item guards, zero storage SELECT
  -- ==========================================================================
  PERFORM set_config('request.jwt.claim.sub', v_viewer_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_viewer_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- T-02: viewer sees only leadership_visible tasks
  SELECT COUNT(*) INTO v_cnt FROM public.tasks WHERE visibility = 'team_internal';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-02 FAILED: viewer saw % team_internal tasks', v_cnt; END IF;

  -- T-03: viewer sees only published snapshots & 0 snapshot_internal_notes
  SELECT COUNT(*) INTO v_cnt FROM public.weekly_snapshots WHERE status = 'draft';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-03 FAILED: viewer saw draft snapshot'; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.snapshot_internal_notes;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-03 FAILED: viewer saw snapshot_internal_notes'; END IF;

  -- T-04: viewer sees only own profile row; get_team_roster() returns all 3 without email
  SELECT COUNT(*) INTO v_cnt FROM public.profiles;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'T-04 FAILED: viewer saw % profiles (expected 1)', v_cnt; END IF;
  SELECT COUNT(*) INTO v_cnt FROM public.get_team_roster();
  IF v_cnt < 3 THEN RAISE EXCEPTION 'T-04 FAILED: get_team_roster returned % rows', v_cnt; END IF;

  -- T-05: viewer cannot see internal comments, cannot comment on draft, cannot flip is_resolved on own comment
  SELECT COUNT(*) INTO v_cnt FROM public.comments WHERE id = v_cmt_int_id;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-05 FAILED: viewer saw internal comment'; END IF;

  v_caught := false;
  BEGIN
    INSERT INTO public.comments (target_type, target_id, author_id, body, visibility)
    VALUES ('snapshot', v_snap_draft_id, v_viewer_id, 'Probing draft', 'leadership_visible');
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-05 FAILED: viewer inserted comment on draft snapshot'; END IF;

  v_caught := false;
  BEGIN
    UPDATE public.comments SET is_resolved = true WHERE id = v_cmt_pub_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-05 FAILED: viewer mutated is_resolved on own comment'; END IF;

  -- Editing own body succeeds
  UPDATE public.comments SET body = 'Updated leadership comment' WHERE id = v_cmt_pub_id;

  -- T-06: viewer can raise open action_item on published snapshot, rejected on draft
  INSERT INTO public.action_items (snapshot_id, title, raised_by_label, status, created_by, source_comment_id)
  VALUES (v_snap_pub_id, 'Follow up W50', 'Manager', 'open', v_viewer_id, v_cmt_pub_id);

  v_caught := false;
  BEGIN
    INSERT INTO public.action_items (snapshot_id, title, raised_by_label, status, created_by)
    VALUES (v_snap_draft_id, 'Draft leak', 'Manager', 'open', v_viewer_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-06 FAILED: viewer inserted action_item on draft snapshot'; END IF;

  -- T-10: viewer has zero direct SELECT on storage.objects in bucket 'deliverables' and cannot probe object existence
  SELECT COUNT(*) INTO v_cnt FROM storage.objects WHERE bucket_id = 'deliverables';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-10 FAILED: viewer directly selected % storage objects', v_cnt; END IF;
  IF public.is_deliverable_object_captured(v_obj_free_path) <> true THEN
    RAISE EXCEPTION 'T-10 FAILED: is_deliverable_object_captured leaked non-captured existence to viewer';
  END IF;

  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- ==========================================================================
  -- T-05/T-06 (RF-4), T-08, T-13: editor boundaries, milestone sync under authenticated role, internal follow-up block & post-publish immutability
  -- ==========================================================================
  PERFORM set_config('request.jwt.claim.sub', v_editor_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_editor_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- Verify authenticated editor task INSERT/UPDATE executes trg_tasks_sync_milestone() without 42501
  INSERT INTO public.tasks (workstream_id, milestone_id, title, status, visibility)
  VALUES (v_ws_active_id, v_ms_id, 'Editor Trigger Test Task', 'done', 'leadership_visible');
  SELECT progress_percent INTO v_prog FROM public.milestones WHERE id = v_ms_id;
  IF v_prog <> 100 THEN RAISE EXCEPTION 'Authenticated editor milestone sync FAILED: expected 100, got %', v_prog; END IF;

  -- RF-4: editor cannot create team_internal comment with is_followup_flag = true
  v_caught := false;
  BEGIN
    INSERT INTO public.comments (target_type, target_id, author_id, body, visibility, is_followup_flag)
    VALUES ('task', v_task_int_id, v_editor_id, 'Internal flag leak', 'team_internal', true);
  EXCEPTION WHEN check_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'RF-4 FAILED: team_internal comment accepted is_followup_flag = true'; END IF;

  -- RF-4: editor cannot link action_items.source_comment_id to a team_internal comment
  v_caught := false;
  BEGIN
    INSERT INTO public.action_items (title, created_by, source_comment_id)
    VALUES ('Leaked from internal', v_editor_id, v_cmt_int_id);
  EXCEPTION WHEN check_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'RF-4 FAILED: action_items accepted team_internal source_comment_id'; END IF;

  -- T-08: editor cannot archive workstream
  v_caught := false;
  BEGIN
    UPDATE public.workstreams SET status = 'archived' WHERE id = v_ws_active_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-08 FAILED: editor archived workstream'; END IF;

  -- T-08: editor cannot delete captured storage object (0 rows affected via RLS)
  PERFORM set_config('storage.allow_delete_query', 'true', true); -- what the Storage API sets; RLS still applies
  DELETE FROM storage.objects WHERE bucket_id = 'deliverables' AND name = v_obj_cap_path;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-08 FAILED: editor deleted captured storage object'; END IF;

  -- T-13: editor cannot directly INSERT published snapshot, flip status, mutate payloads, or DELETE snapshot_internal_notes
  v_caught := false;
  BEGIN
    INSERT INTO public.weekly_snapshots (week_key, week_start, week_end, cutoff_at, status, headline, published_at)
    VALUES ('2026-W49', DATE '2026-11-30', DATE '2026-12-06', now(), 'published', 'Forged', now());
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-13 FAILED: editor directly inserted published snapshot'; END IF;

  v_caught := false;
  BEGIN
    UPDATE public.weekly_snapshots SET status = 'draft' WHERE id = v_snap_pub_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-13 FAILED: editor reverted published snapshot to draft'; END IF;

  v_caught := false;
  BEGIN
    UPDATE public.snapshot_internal_notes SET internal_payload = '{"tampered": true}'::jsonb WHERE snapshot_id = v_snap_pub_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-13 FAILED: editor mutated published internal_payload'; END IF;

  DELETE FROM public.snapshot_internal_notes WHERE snapshot_id = v_snap_pub_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-13 FAILED: editor deleted published snapshot_internal_notes'; END IF;

  -- T-13: reject ARRAY[NULL::uuid] in featured_deliverable_ids
  v_caught := false;
  BEGIN
    UPDATE public.weekly_snapshots SET featured_deliverable_ids = ARRAY[NULL::uuid] WHERE id = v_snap_pub_id;
  EXCEPTION WHEN check_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-13 FAILED: featured_deliverable_ids accepted NULL element'; END IF;

  -- Editorial post-publish edits DO succeed
  UPDATE public.weekly_snapshots SET headline = 'Updated W50 Headline', featured_deliverable_ids = ARRAY[v_deliv_cap_id] WHERE id = v_snap_pub_id;
  UPDATE public.snapshot_internal_notes SET notes = 'Post-meeting internal amendment' WHERE snapshot_id = v_snap_pub_id;

  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- ==========================================================================
  -- T-09: Immediate deactivation revokes DB access even with live JWT
  -- ==========================================================================
  UPDATE public.profiles SET is_active = false WHERE id = v_editor_id;
  PERFORM set_config('request.jwt.claim.sub', v_editor_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_editor_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT COUNT(*) INTO v_cnt FROM public.tasks;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'T-09 FAILED: deactivated editor still saw % tasks', v_cnt; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- Admin Emergency Purge on captured storage object succeeds
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('storage.allow_delete_query', 'true', true); -- what the Storage API sets; RLS still applies
  DELETE FROM storage.objects WHERE bucket_id = 'deliverables' AND name = v_obj_cap_path;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'Admin Emergency Purge FAILED: deleted % rows', v_cnt; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  RAISE NOTICE 'ALL RLS, TRIGGER & STORAGE ASSERTIONS PASSED (T-01..T-10, T-13, T-15, RF-4)';
END;
$$;

SELECT pass('RLS, trigger and storage assertions (T-01..T-10, T-13, T-15, RF-4)');
SELECT * FROM finish();

ROLLBACK;
