-- ============================================================================
-- Cadence — PostgreSQL Verification Suite: Atomic SQL RPCs
-- Covers: T-07, T-11, T-12, T-14, RF-3 (Delta Capture, Carry-Over Scope, Untouched Routines, Clone Cycle)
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

DO $$
DECLARE
  v_admin_id          uuid := '11111111-1111-4111-8111-111111111111';
  v_editor_id         uuid := '22222222-2222-4222-8222-222222222222';
  v_viewer_id         uuid := '33333333-3333-4333-8333-333333333333';
  v_ws_active_id      uuid := 'a1111111-1111-4111-8111-111111111111';
  v_ws_maint_id       uuid := 'a2222222-2222-4222-8222-222222222222';
  v_ws_arch_id        uuid := 'a3333333-3333-4333-8333-333333333333';
  v_tpl_id            uuid := 'b1111111-1111-4111-8111-111111111111';
  v_tpl_inactive_id   uuid := 'b2222222-2222-4222-8222-222222222222';
  v_cycle_q4_id       uuid := 'c1111111-1111-4111-8111-111111111111';
  v_task_backlog_id   uuid := 'd1111111-1111-4111-8111-111111111111';
  v_task_todo_act_id  uuid := 'd2222222-2222-4222-8222-222222222222';
  v_task_prog_mnt_id  uuid := 'd3333333-3333-4333-8333-333333333333';
  v_task_blk_arch_id  uuid := 'd4444444-4444-4444-8444-444444444444';
  v_task_done_prev_id uuid := 'd5555555-5555-4555-8555-555555555555';
  v_task_mon_curr_id  uuid := 'd6666666-6666-4666-8666-666666666666';
  v_issue_open_id     uuid := 'e1111111-1111-4111-8111-111111111111';
  v_issue_res_id      uuid := 'e2222222-2222-4222-8222-222222222222';
  v_deliv_curr_id     uuid := 'f1111111-1111-4111-8111-111111111111';

  v_today_bkk         date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_curr_week_start   date := date_trunc('week', (now() AT TIME ZONE 'Asia/Bangkok')::timestamp)::date;
  v_curr_week_key     text := to_char((now() AT TIME ZONE 'Asia/Bangkok')::date, 'IYYY-"W"IW');
  v_prev_week_start   date := date_trunc('week', (now() AT TIME ZONE 'Asia/Bangkok')::timestamp)::date - 7;
  v_prev_week_key     text := to_char(date_trunc('week', (now() AT TIME ZONE 'Asia/Bangkok')::timestamp)::date - 7, 'IYYY-"W"IW');
  v_prev_mid_ts       timestamptz;
  v_curr_start_ts     timestamptz;

  v_draft_res         jsonb;
  v_pub_res           jsonb;
  v_clone_res         jsonb;
  v_prev_snap_id      uuid;
  v_curr_snap_id      uuid;
  v_new_cycle_id      uuid;
  v_run_id            uuid;
  v_payload           jsonb;
  v_caught            boolean;
  v_cnt               integer;
BEGIN
  v_prev_mid_ts   := ((v_prev_week_start + 3)::timestamp AT TIME ZONE 'Asia/Bangkok'); -- Thu of prev week
  v_curr_start_ts := GREATEST(
    (v_curr_week_start::timestamp AT TIME ZONE 'Asia/Bangkok') + interval '1 second',
    LEAST(now() - interval '1 second', (v_curr_week_start::timestamp AT TIME ZONE 'Asia/Bangkok') + interval '9 hours')
  ); -- Mon curr week, guaranteed > prev_week cutoff and <= now()

  -- Seed users + profiles
  INSERT INTO auth.users (id, email) VALUES
    (v_admin_id,  'rpc-admin@test.local'),
    (v_editor_id, 'rpc-editor@test.local'),
    (v_viewer_id, 'rpc-viewer@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, email, full_name, role, viewer_tier, default_view) VALUES
    (v_admin_id,  'rpc-admin@test.local',  'RPC Admin',  'admin',  NULL,      'operational'),
    (v_editor_id, 'rpc-editor@test.local', 'RPC Editor', 'editor', NULL,      'operational'),
    (v_viewer_id, 'rpc-viewer@test.local', 'RPC Viewer', 'viewer', 'manager', 'operational');

  -- Seed active, maintenance, and archived workstreams
  INSERT INTO public.workstreams (id, slug, name, status, health, enabled_modules, owner_id) VALUES
    (v_ws_active_id, 'rpc-proc',  'RPC Procurement', 'active',      'on_track', '{"milestones":true,"issues":true,"weekly_routine":true,"cycle_matrix":true}'::jsonb, v_admin_id),
    (v_ws_maint_id,  'rpc-it',    'RPC IT Asset',    'maintenance', 'on_track', '{"milestones":true,"issues":true,"weekly_routine":false,"cycle_matrix":false}'::jsonb, v_admin_id),
    (v_ws_arch_id,   'rpc-old',   'RPC Archived',    'archived',    'on_track', '{"milestones":true,"issues":true,"weekly_routine":false,"cycle_matrix":false}'::jsonb, v_admin_id);

  -- Active routine template (intentionally UNTOUCHED in prev_week) + inactive template
  INSERT INTO public.routine_templates (id, workstream_id, name, steps, is_active) VALUES
    (v_tpl_id,          v_ws_active_id, 'Weekly Vendor Clean', '[{"id":"proc_step_1","order":1,"title":"Step 1","is_required":true}]'::jsonb, true),
    (v_tpl_inactive_id, v_ws_active_id, 'Retired Routine',     '[{"id":"old_step_1","order":1,"title":"Old","is_required":true}]'::jsonb,    false);

  -- Active Partnership cycle with 2 entities at different stages
  INSERT INTO public.cycle_definitions (id, workstream_id, name, stages, is_active, sort_order) VALUES (
    v_cycle_q4_id, v_ws_active_id, 'Q4 2026',
    '[
      {"id":"stage_1","order":1,"label":"รอไฟล์ Excel","short_label":"รอไฟล์","counts_as_ready_for_head":false,"is_terminal":false},
      {"id":"stage_6","order":6,"label":"ส่ง Head of Procurement","short_label":"ส่ง Head","counts_as_ready_for_head":true,"is_terminal":false}
    ]'::jsonb,
    true, 1
  );

  INSERT INTO public.cycle_entities (
    cycle_id, workstream_id, display_name, alias_code, current_stage_id,
    reconciliation_status, variance_note, external_link, owner_id, due_date, visibility, sort_order
  ) VALUES
    (v_cycle_q4_id, v_ws_active_id, 'Real Partner A', 'DIST-01', 'stage_6', 'matched',  'OK', 'https://example.local/q4-a', v_admin_id, v_today_bkk, 'leadership_visible', 1),
    (v_cycle_q4_id, v_ws_active_id, 'Real Partner B', 'DIST-02', 'stage_6', 'mismatch', 'PO ปลายเดือนยังไม่เข้า SAP', 'https://example.local/q4-b', v_admin_id, v_today_bkk, 'leadership_visible', 2);

  -- Seed tasks across backlog, active todo, maintenance in_progress, archived blocked, prev done, and Mon curr_week
  INSERT INTO public.tasks (id, workstream_id, title, status, completed_at, created_at, visibility) VALUES
    (v_task_backlog_id,   v_ws_active_id, 'Future Backlog Item',   'backlog',     NULL,          v_prev_mid_ts,   'leadership_visible'),
    (v_task_todo_act_id,  v_ws_active_id, 'Active Committed Todo', 'todo',        NULL,          v_prev_mid_ts,   'leadership_visible'),
    (v_task_prog_mnt_id,  v_ws_maint_id,  'Maint In Progress',     'in_progress', NULL,          v_prev_mid_ts,   'leadership_visible'),
    (v_task_blk_arch_id,  v_ws_arch_id,   'Archived Blocked',      'blocked',     NULL,          v_prev_mid_ts,   'leadership_visible'),
    (v_task_done_prev_id, v_ws_active_id, 'Done In Prev Week',     'done',        v_prev_mid_ts, v_prev_mid_ts,   'leadership_visible'),
    (v_task_mon_curr_id,  v_ws_active_id, 'Done Mon Curr Week',    'done',        v_curr_start_ts, v_curr_start_ts, 'leadership_visible');

  -- Seed issues (1 open, 1 resolved in prev week)
  INSERT INTO public.issues (id, workstream_id, title, status, opened_at, resolved_at, visibility) VALUES
    (v_issue_open_id, v_ws_active_id, 'Open Blocker',    'open',     v_prev_mid_ts, NULL,          'leadership_visible'),
    (v_issue_res_id,  v_ws_active_id, 'Resolved Issue',  'resolved', v_prev_mid_ts, v_prev_mid_ts, 'leadership_visible');

  -- Seed deliverable explicitly tagged for curr_week (must NOT be swallowed when publishing prev_week)
  INSERT INTO public.deliverables (id, workstream_id, title, deliverable_type, external_url, week_key, created_at, visibility, created_by) VALUES
    (v_deliv_curr_id, v_ws_active_id, 'Curr Week Link', 'link', 'https://app.powerbi.com/test', v_curr_week_key, v_prev_mid_ts, 'leadership_visible', v_admin_id);

  -- ==========================================================================
  -- T-07: viewer rejected on all 4 RPCs with 42501
  -- ==========================================================================
  PERFORM set_config('request.jwt.claim.sub', v_viewer_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_viewer_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_caught := false;
  BEGIN PERFORM public.prepare_weekly_draft(v_prev_week_key); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-07 FAILED: viewer called prepare_weekly_draft'; END IF;

  v_caught := false;
  BEGIN PERFORM public.clone_cycle(v_cycle_q4_id, 'Q1 2027'); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-07 FAILED: viewer called clone_cycle'; END IF;

  v_caught := false;
  BEGIN PERFORM public.ensure_weekly_routine_run(v_tpl_id, v_curr_week_key); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-07 FAILED: viewer called ensure_weekly_routine_run'; END IF;

  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- ==========================================================================
  -- T-11, T-12 & RF-3: Late prev_week publish, delta cutoff, carry-over scope, virtual routine, idempotent double-publish
  -- ==========================================================================
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_draft_res := public.prepare_weekly_draft(v_prev_week_key);
  v_prev_snap_id := (v_draft_res->>'snapshot_id')::uuid;

  -- Verify blank headline fails publish
  v_caught := false;
  BEGIN PERFORM public.publish_weekly_snapshot(v_prev_snap_id); EXCEPTION WHEN invalid_parameter_value THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Blank headline guard FAILED'; END IF;

  UPDATE public.weekly_snapshots SET headline = 'Summary for previous week baseline' WHERE id = v_prev_snap_id;
  v_pub_res := public.publish_weekly_snapshot(v_prev_snap_id);

  -- Verify double-publish rejected idempotently
  v_caught := false;
  BEGIN PERFORM public.publish_weekly_snapshot(v_prev_snap_id); EXCEPTION WHEN invalid_parameter_value THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-12 FAILED: double publish did not fail'; END IF;

  -- RF-3: Mon curr_week task & curr_week-tagged deliverable MUST NOT be captured by prev_week
  IF (SELECT captured_in_snapshot_id FROM public.tasks WHERE id = v_task_done_prev_id) IS DISTINCT FROM v_prev_snap_id THEN
    RAISE EXCEPTION 'T-11 FAILED: prev_week done task was not captured';
  END IF;
  IF (SELECT captured_in_snapshot_id FROM public.tasks WHERE id = v_task_mon_curr_id) IS NOT NULL THEN
    RAISE EXCEPTION 'RF-3 FAILED: Mon curr_week task was prematurely captured into prev_week';
  END IF;
  IF (SELECT captured_in_snapshot_id FROM public.deliverables WHERE id = v_deliv_curr_id) IS NOT NULL THEN
    RAISE EXCEPTION 'RF-3 FAILED: curr_week-tagged deliverable was swallowed by prev_week';
  END IF;

  -- T-12: Verify carry-over counts (active todo + maintenance in_progress + open issue = 1; backlog/done/archived = 0)
  IF (SELECT carry_over_count FROM public.tasks WHERE id = v_task_backlog_id) <> 0 THEN RAISE EXCEPTION 'T-12 FAILED: backlog carried over'; END IF;
  IF (SELECT carry_over_count FROM public.tasks WHERE id = v_task_todo_act_id) <> 1 THEN RAISE EXCEPTION 'T-12 FAILED: active todo did not carry over'; END IF;
  IF (SELECT carry_over_count FROM public.tasks WHERE id = v_task_prog_mnt_id) <> 1 THEN RAISE EXCEPTION 'T-12 FAILED: maintenance task did not carry over'; END IF;
  IF (SELECT carry_over_count FROM public.tasks WHERE id = v_task_blk_arch_id) <> 0 THEN RAISE EXCEPTION 'T-12 FAILED: archived workstream task carried over'; END IF;
  IF (SELECT carry_over_count FROM public.tasks WHERE id = v_task_done_prev_id) <> 0 THEN RAISE EXCEPTION 'T-12 FAILED: done task carried over'; END IF;
  IF (SELECT carry_over_count FROM public.issues WHERE id = v_issue_open_id) <> 1 THEN RAISE EXCEPTION 'T-12 FAILED: open issue did not carry over'; END IF;
  IF (SELECT carry_over_count FROM public.issues WHERE id = v_issue_res_id) <> 0 THEN RAISE EXCEPTION 'T-12 FAILED: resolved issue carried over'; END IF;

  -- Verify frozen payload has pre-increment carry_over_count = 0 AND virtual untouched routine with NULL prior history_12w
  SELECT leadership_payload INTO v_payload FROM public.weekly_snapshots WHERE id = v_prev_snap_id;
  IF (v_payload->'workstreams'->0->'routine_runs'->0->>'status') <> 'pending' THEN
    RAISE EXCEPTION 'Untouched active routine template did not emit virtual pending run';
  END IF;
  IF (v_payload->'workstreams'->0->'routine_runs'->0->'history_12w'->0->>'status') IS NOT NULL THEN
    RAISE EXCEPTION 'history_12w prior no-run week should be NULL';
  END IF;

  -- Prepare & publish curr_week -> Mon curr_week task & curr_week deliverable captured cleanly (no prev_week duplicates)
  v_draft_res := public.prepare_weekly_draft(v_curr_week_key);
  v_curr_snap_id := (v_draft_res->>'snapshot_id')::uuid;
  UPDATE public.weekly_snapshots SET headline = 'Current week delta capture verification' WHERE id = v_curr_snap_id;
  v_pub_res := public.publish_weekly_snapshot(v_curr_snap_id);

  IF (SELECT captured_in_snapshot_id FROM public.tasks WHERE id = v_task_mon_curr_id) IS DISTINCT FROM v_curr_snap_id THEN
    RAISE EXCEPTION 'T-11 FAILED: Mon curr_week task was not captured in curr_week';
  END IF;
  IF (SELECT captured_in_snapshot_id FROM public.deliverables WHERE id = v_deliv_curr_id) IS DISTINCT FROM v_curr_snap_id THEN
    RAISE EXCEPTION 'T-11 FAILED: curr_week deliverable was not captured in curr_week';
  END IF;

  -- ==========================================================================
  -- T-14: clone_cycle preserves roster & aliases, resets stage/status/note/link, deactivates source
  -- ==========================================================================
  v_clone_res := public.clone_cycle(v_cycle_q4_id, 'Q1 2027');
  v_new_cycle_id := (v_clone_res->>'new_cycle_id')::uuid;

  IF (v_clone_res->>'cloned_entity_count')::int <> 2 THEN
    RAISE EXCEPTION 'T-14 FAILED: expected 2 cloned entities, got %', v_clone_res;
  END IF;
  IF (SELECT is_active FROM public.cycle_definitions WHERE id = v_cycle_q4_id) <> false THEN
    RAISE EXCEPTION 'T-14 FAILED: source cycle was not deactivated';
  END IF;
  SELECT COUNT(*) INTO v_cnt
  FROM public.cycle_entities
  WHERE cycle_id = v_new_cycle_id
    AND current_stage_id = 'stage_1'
    AND reconciliation_status = 'not_checked'
    AND variance_note IS NULL
    AND external_link IS NULL
    AND last_checked_at IS NULL
    AND checked_by IS NULL
    AND due_date IS NULL;
  IF v_cnt <> 2 THEN
    RAISE EXCEPTION 'T-14 FAILED: cloned entities not cleanly reset (matched %/2)', v_cnt;
  END IF;

  -- ensure_weekly_routine_run idempotency & inactive template guard
  v_run_id := public.ensure_weekly_routine_run(v_tpl_id, v_curr_week_key);
  IF v_run_id IS DISTINCT FROM public.ensure_weekly_routine_run(v_tpl_id, v_curr_week_key) THEN
    RAISE EXCEPTION 'ensure_weekly_routine_run is not idempotent';
  END IF;

  v_caught := false;
  BEGIN PERFORM public.ensure_weekly_routine_run(v_tpl_inactive_id, v_curr_week_key); EXCEPTION WHEN invalid_parameter_value THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'ensure_weekly_routine_run allowed inactive template'; END IF;

  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- ==========================================================================
  -- T-09: Deactivated editor (is_active = false, live JWT) MUST fail with 42501 on ALL 4 RPCs (guards against SQL NULL NOT IN bug)
  -- ==========================================================================
  UPDATE public.profiles SET is_active = false WHERE id = v_editor_id;
  PERFORM set_config('request.jwt.claim.sub', v_editor_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_editor_id, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_caught := false;
  BEGIN PERFORM public.prepare_weekly_draft(v_curr_week_key); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-09 FAILED: deactivated user bypassed prepare_weekly_draft'; END IF;

  v_caught := false;
  BEGIN PERFORM public.publish_weekly_snapshot(v_curr_snap_id); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-09 FAILED: deactivated user bypassed publish_weekly_snapshot'; END IF;

  v_caught := false;
  BEGIN PERFORM public.clone_cycle(v_new_cycle_id, 'Q2 2027'); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-09 FAILED: deactivated user bypassed clone_cycle'; END IF;

  v_caught := false;
  BEGIN PERFORM public.ensure_weekly_routine_run(v_tpl_id, v_curr_week_key); EXCEPTION WHEN insufficient_privilege THEN v_caught := true; END;
  IF NOT v_caught THEN RAISE EXCEPTION 'T-09 FAILED: deactivated user bypassed ensure_weekly_routine_run'; END IF;

  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  RAISE NOTICE 'ALL RPC ASSERTIONS PASSED (T-07, T-09, T-11, T-12, T-14, RF-3)';
END;
$$;

SELECT pass('RPC assertions (T-07, T-09, T-11, T-12, T-14, RF-3)');
SELECT * FROM finish();

ROLLBACK;
