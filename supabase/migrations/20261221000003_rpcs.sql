-- ============================================================================
-- Cadence — Migration 0003: Atomic SQL RPCs
-- Companion Spec: docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md §5
-- RPCs Exported:
--   1. public.prepare_weekly_draft(p_week_key text DEFAULT NULL) RETURNS jsonb
--   2. public.publish_weekly_snapshot(p_snapshot_id uuid) RETURNS jsonb
--   3. public.clone_cycle(p_source_cycle_id uuid, p_new_name text, p_deactivate_source boolean DEFAULT true) RETURNS jsonb
--   4. public.ensure_weekly_routine_run(p_template_id uuid, p_week_key text DEFAULT NULL) RETURNS uuid
-- Internal Helpers (REVOKED from PUBLIC, authenticated, anon):
--   * public._build_visibility_payload(...)
--   * public._build_snapshot_payloads(...)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Internal Snapshot Payload Builders (NOT callable directly by clients)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._build_visibility_payload(
  p_vis        text,
  p_week_key   text,
  p_week_start date,
  p_week_end   date,
  p_cutoff_at  timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_workstreams  jsonb;
  v_deliverables jsonb;
  v_metrics      jsonb;
BEGIN
  -- Per-workstream full detail across active & maintenance workstreams (excluding archived)
  SELECT COALESCE(jsonb_agg(ws_obj ORDER BY ws_sort, ws_name), '[]'::jsonb)
  INTO v_workstreams
  FROM (
    SELECT
      w.sort_order AS ws_sort,
      w.name       AS ws_name,
      jsonb_build_object(
        'id', w.id,
        'slug', w.slug,
        'name', w.name,
        'status', w.status,
        'health', w.health,
        'current_phase', w.current_phase,
        'progress_percent', w.progress_percent,
        'owner_id', w.owner_id,
        'owner_name', p_owner.full_name,
        'enabled_modules', w.enabled_modules,
        'primary_link', w.primary_link,
        'sort_order', w.sort_order,
        'milestones', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', m.id, 'title', m.title, 'description', m.description,
            'target_date', m.target_date, 'progress_percent', m.progress_percent,
            'manual_progress', m.manual_progress, 'status', m.status, 'sort_order', m.sort_order
          ) ORDER BY m.sort_order, m.created_at)
          FROM public.milestones m
          WHERE m.workstream_id = w.id AND m.visibility = p_vis
        ), '[]'::jsonb),
        'completed_tasks', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', t.id, 'milestone_id', t.milestone_id, 'title', t.title, 'description', t.description,
            'owner_id', t.owner_id, 'owner_name', po.full_name,
            'due_date', t.due_date, 'completed_at', t.completed_at, 'carry_over_count', t.carry_over_count
          ) ORDER BY t.completed_at DESC)
          FROM public.tasks t
          LEFT JOIN public.profiles po ON po.id = t.owner_id
          WHERE t.workstream_id = w.id AND t.visibility = p_vis
            AND t.status = 'done' AND t.captured_in_snapshot_id IS NULL
            AND t.completed_at <= p_cutoff_at
        ), '[]'::jsonb),
        'active_tasks', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', t.id, 'milestone_id', t.milestone_id, 'title', t.title, 'description', t.description,
            'status', t.status, 'owner_id', t.owner_id, 'owner_name', po.full_name,
            'due_date', t.due_date, 'carry_over_count', t.carry_over_count
          ) ORDER BY t.carry_over_count DESC, t.due_date ASC NULLS LAST, t.created_at ASC)
          FROM public.tasks t
          LEFT JOIN public.profiles po ON po.id = t.owner_id
          WHERE t.workstream_id = w.id AND t.visibility = p_vis
            AND t.status IN ('todo', 'in_progress', 'blocked') -- strictly excludes backlog & done
            AND t.created_at <= p_cutoff_at
        ), '[]'::jsonb),
        'open_issues', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', i.id, 'title', i.title, 'description', i.description,
            'category', i.category, 'severity', i.severity, 'waiting_on', i.waiting_on,
            'status', i.status, 'owner_id', i.owner_id, 'owner_name', po.full_name,
            'opened_at', i.opened_at,
            'age_days', GREATEST(0, ((p_cutoff_at AT TIME ZONE 'Asia/Bangkok')::date - (i.opened_at AT TIME ZONE 'Asia/Bangkok')::date)),
            'carry_over_count', i.carry_over_count
          ) ORDER BY i.opened_at ASC)
          FROM public.issues i
          LEFT JOIN public.profiles po ON po.id = i.owner_id
          WHERE i.workstream_id = w.id AND i.visibility = p_vis
            AND i.status IN ('open', 'in_progress') AND i.opened_at <= p_cutoff_at
        ), '[]'::jsonb),
        'resolved_issues', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', i.id, 'title', i.title, 'category', i.category, 'severity', i.severity,
            'waiting_on', i.waiting_on, 'opened_at', i.opened_at,
            'resolved_at', i.resolved_at, 'resolution_note', i.resolution_note,
            'carry_over_count', i.carry_over_count
          ) ORDER BY i.resolved_at DESC)
          FROM public.issues i
          WHERE i.workstream_id = w.id AND i.visibility = p_vis
            AND i.status = 'resolved' AND i.captured_in_snapshot_id IS NULL
            AND i.resolved_at <= p_cutoff_at
        ), '[]'::jsonb),
        'routine_runs', CASE
          WHEN p_vis = 'leadership_visible' AND (w.enabled_modules->>'weekly_routine')::boolean = true THEN COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', r.id,
              'template_id', rt.id,
              'template_name', rt.name,
              'week_key', p_week_key,
              'status', COALESCE(r.status, 'pending'),
              'step_states', COALESCE(
                r.step_states,
                (
                  SELECT COALESCE(jsonb_agg(jsonb_build_object(
                    'step_id', s->>'id',
                    'order', COALESCE((s->>'order')::int, 0),
                    'title', s->>'title',
                    'is_required', COALESCE((s->>'is_required')::boolean, true),
                    'checked', false,
                    'checked_at', NULL,
                    'checked_by', NULL
                  ) ORDER BY COALESCE((s->>'order')::int, 0)), '[]'::jsonb)
                  FROM jsonb_array_elements(rt.steps) s
                )
              ),
              'history_12w', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                  'week_key', wk.wk_key,
                  'status', CASE
                    WHEN rh.id IS NOT NULL THEN rh.status
                    WHEN wk.wk_key = p_week_key THEN 'pending'
                    ELSE NULL
                  END
                ) ORDER BY wk.wk_start ASC)
                FROM (
                  SELECT (p_week_start - (n * 7)) AS wk_start,
                         to_char((p_week_start - (n * 7)), 'IYYY-"W"IW') AS wk_key
                  FROM generate_series(0, 11) AS n
                ) wk
                LEFT JOIN public.routine_runs rh
                  ON rh.template_id = rt.id
                 AND rh.week_key = wk.wk_key
                 AND rh.visibility = 'leadership_visible'
              ), '[]'::jsonb),
              'notes', COALESCE(r.notes, ''),
              'performed_by', r.performed_by,
              'performed_by_name', pp.full_name,
              'completed_at', r.completed_at
            ) ORDER BY rt.name ASC)
            FROM public.routine_templates rt
            LEFT JOIN public.routine_runs r
              ON r.template_id = rt.id
             AND r.week_key = p_week_key
             AND r.visibility = 'leadership_visible'
            LEFT JOIN public.profiles pp ON pp.id = r.performed_by
            WHERE rt.workstream_id = w.id
              AND (rt.is_active = true OR r.id IS NOT NULL)
              -- If a team_internal run already exists for (rt, p_week_key), do not emit a virtual leadership stub
              AND NOT EXISTS (
                SELECT 1 FROM public.routine_runs ri
                WHERE ri.template_id = rt.id
                  AND ri.week_key = p_week_key
                  AND ri.visibility = 'team_internal'
              )
          ), '[]'::jsonb)
          ELSE COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', r.id, 'template_id', r.template_id, 'template_name', rt.name,
              'week_key', r.week_key, 'status', r.status, 'step_states', r.step_states,
              'history_12w', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                  'week_key', wk.wk_key,
                  'status', rh.status
                ) ORDER BY wk.wk_start ASC)
                FROM (
                  SELECT (p_week_start - (n * 7)) AS wk_start,
                         to_char((p_week_start - (n * 7)), 'IYYY-"W"IW') AS wk_key
                  FROM generate_series(0, 11) AS n
                ) wk
                LEFT JOIN public.routine_runs rh
                  ON rh.template_id = r.template_id
                 AND rh.week_key = wk.wk_key
                 AND rh.visibility = p_vis
              ), '[]'::jsonb),
              'notes', r.notes, 'performed_by', r.performed_by, 'performed_by_name', pp.full_name,
              'completed_at', r.completed_at
            ) ORDER BY rt.name ASC)
            FROM public.routine_runs r
            JOIN public.routine_templates rt ON rt.id = r.template_id
            LEFT JOIN public.profiles pp ON pp.id = r.performed_by
            WHERE r.workstream_id = w.id AND r.week_key = p_week_key AND r.visibility = p_vis
          ), '[]'::jsonb)
        END,
        'cycles', CASE
          WHEN (w.enabled_modules->>'cycle_matrix')::boolean = true THEN COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'cycle_id', c.id,
              'name', c.name,
              'stages', c.stages,
              'summary', jsonb_build_object(
                'total', (SELECT COUNT(*) FROM public.cycle_entities ce WHERE ce.cycle_id = c.id AND ce.visibility = p_vis),
                'matched', (SELECT COUNT(*) FROM public.cycle_entities ce WHERE ce.cycle_id = c.id AND ce.visibility = p_vis AND ce.reconciliation_status = 'matched'),
                'mismatch', (SELECT COUNT(*) FROM public.cycle_entities ce WHERE ce.cycle_id = c.id AND ce.visibility = p_vis AND ce.reconciliation_status = 'mismatch'),
                'not_checked', (SELECT COUNT(*) FROM public.cycle_entities ce WHERE ce.cycle_id = c.id AND ce.visibility = p_vis AND ce.reconciliation_status = 'not_checked'),
                'ready_for_head', (
                  SELECT COUNT(*)
                  FROM public.cycle_entities ce
                  WHERE ce.cycle_id = c.id AND ce.visibility = p_vis
                    AND EXISTS (
                      SELECT 1 FROM jsonb_array_elements(c.stages) s
                      WHERE s->>'id' = ce.current_stage_id
                        AND COALESCE((s->>'counts_as_ready_for_head')::boolean, false) = true
                    )
                ),
                'ready_for_meeting', (
                  SELECT COUNT(*)
                  FROM public.cycle_entities ce
                  WHERE ce.cycle_id = c.id AND ce.visibility = p_vis
                    AND EXISTS (
                      SELECT 1 FROM jsonb_array_elements(c.stages) s
                      WHERE s->>'id' = ce.current_stage_id
                        AND COALESCE((s->>'is_terminal')::boolean, false) = true
                    )
                ),
                'stage_counts', COALESCE((
                  SELECT jsonb_agg(jsonb_build_object(
                    'stage_id', s->>'id',
                    'label', s->>'label',
                    'count', (SELECT COUNT(*) FROM public.cycle_entities ce WHERE ce.cycle_id = c.id AND ce.visibility = p_vis AND ce.current_stage_id = s->>'id')
                  ) ORDER BY COALESCE((s->>'order')::int, 0))
                  FROM jsonb_array_elements(c.stages) s
                ), '[]'::jsonb)
              ),
              'entities', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                  'id', ce.id,
                  'display_name', ce.display_name,
                  'alias_code', ce.alias_code,
                  'current_stage_id', ce.current_stage_id,
                  'current_stage_label', (SELECT s->>'label' FROM jsonb_array_elements(c.stages) s WHERE s->>'id' = ce.current_stage_id LIMIT 1),
                  'reconciliation_status', ce.reconciliation_status,
                  'last_checked_at', ce.last_checked_at,
                  'checked_by', ce.checked_by,
                  'checked_by_name', pc.full_name,
                  'variance_note', ce.variance_note,
                  'owner_id', ce.owner_id,
                  'owner_name', po.full_name,
                  'due_date', ce.due_date,
                  'external_link', ce.external_link,
                  'sort_order', ce.sort_order
                ) ORDER BY ce.sort_order, ce.alias_code)
                FROM public.cycle_entities ce
                LEFT JOIN public.profiles pc ON pc.id = ce.checked_by
                LEFT JOIN public.profiles po ON po.id = ce.owner_id
                WHERE ce.cycle_id = c.id AND ce.visibility = p_vis
              ), '[]'::jsonb)
            ) ORDER BY c.sort_order, c.created_at)
            FROM public.cycle_definitions c
            WHERE c.workstream_id = w.id AND c.is_active = true
          ), '[]'::jsonb)
          ELSE '[]'::jsonb
        END
      ) AS ws_obj
    FROM public.workstreams w
    LEFT JOIN public.profiles p_owner ON p_owner.id = w.owner_id
    WHERE w.status IN ('active', 'maintenance')
  ) sub;

  -- Deliverables captured in this window (prevents swallowing future-week tagged deliverables early)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'workstream_id', d.workstream_id,
    'workstream_name', w.name,
    'title', d.title,
    'caption', d.caption,
    'deliverable_type', d.deliverable_type,
    'image_path', d.image_path,
    'before_image_path', d.before_image_path,
    'external_url', d.external_url,
    'week_key', d.week_key,
    'is_featured', d.is_featured,
    'created_by', d.created_by,
    'created_by_name', pc.full_name,
    'created_at', d.created_at
  ) ORDER BY d.is_featured DESC, d.created_at DESC), '[]'::jsonb)
  INTO v_deliverables
  FROM public.deliverables d
  JOIN public.workstreams w ON w.id = d.workstream_id
  LEFT JOIN public.profiles pc ON pc.id = d.created_by
  WHERE w.status IN ('active', 'maintenance')
    AND d.visibility = p_vis
    AND d.captured_in_snapshot_id IS NULL
    AND ((d.created_at <= p_cutoff_at AND d.week_key <= p_week_key) OR d.week_key = p_week_key);

  SELECT jsonb_build_object(
    'workstreams_total',      jsonb_array_length(v_workstreams),
    'on_track_count',         (SELECT COUNT(*) FROM jsonb_array_elements(v_workstreams) w WHERE w->>'health' = 'on_track'),
    'at_risk_count',          (SELECT COUNT(*) FROM jsonb_array_elements(v_workstreams) w WHERE w->>'health' = 'at_risk'),
    'blocked_count',          (SELECT COUNT(*) FROM jsonb_array_elements(v_workstreams) w WHERE w->>'health' = 'blocked'),
    'completed_tasks_count',  COALESCE((SELECT SUM(jsonb_array_length(w->'completed_tasks')) FROM jsonb_array_elements(v_workstreams) w), 0),
    'active_tasks_count',     COALESCE((SELECT SUM(jsonb_array_length(w->'active_tasks')) FROM jsonb_array_elements(v_workstreams) w), 0),
    'carry_over_tasks_count', COALESCE((
      SELECT COUNT(*) FROM jsonb_array_elements(v_workstreams) w,
             jsonb_array_elements(w->'active_tasks') t
      WHERE (t->>'carry_over_count')::int > 0
    ), 0),
    'open_issues_count',      COALESCE((SELECT SUM(jsonb_array_length(w->'open_issues')) FROM jsonb_array_elements(v_workstreams) w), 0),
    'resolved_issues_count',  COALESCE((SELECT SUM(jsonb_array_length(w->'resolved_issues')) FROM jsonb_array_elements(v_workstreams) w), 0),
    'routine_anomaly_count',  COALESCE((
      SELECT COUNT(*) FROM jsonb_array_elements(v_workstreams) w,
             jsonb_array_elements(w->'routine_runs') r
      WHERE r->>'status' = 'completed_with_issues'
    ), 0),
    'deliverables_count',     jsonb_array_length(v_deliverables)
  ) INTO v_metrics;

  RETURN jsonb_build_object(
    'schema_version',  1,
    'week_key',        p_week_key,
    'week_start',      p_week_start,
    'week_end',        p_week_end,
    'captured_at',     now(),
    'cutoff_at',       p_cutoff_at,
    'summary_metrics', v_metrics,
    'workstreams',     v_workstreams,
    'deliverables',    v_deliverables
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._build_snapshot_payloads(
  p_week_key   text,
  p_week_start date,
  p_week_end   date,
  p_cutoff_at  timestamptz
)
RETURNS TABLE (leadership_payload jsonb, internal_payload jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    public._build_visibility_payload('leadership_visible', p_week_key, p_week_start, p_week_end, p_cutoff_at),
    public._build_visibility_payload('team_internal',      p_week_key, p_week_start, p_week_end, p_cutoff_at);
$$;

REVOKE ALL ON FUNCTION public._build_visibility_payload(text, text, date, date, timestamptz) FROM PUBLIC, authenticated, anon;
REVOKE ALL ON FUNCTION public._build_snapshot_payloads(text, date, date, timestamptz) FROM PUBLIC, authenticated, anon;

-- ----------------------------------------------------------------------------
-- 2. RPC (a): public.prepare_weekly_draft(p_week_key text DEFAULT NULL)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prepare_weekly_draft(p_week_key text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today_bkk          date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_curr_week_start    date := date_trunc('week', (now() AT TIME ZONE 'Asia/Bangkok')::timestamp)::date;
  v_week_key           text;
  v_week_start         date;
  v_week_end           date;
  v_cutoff_at          timestamptz;
  v_existing           public.weekly_snapshots%ROWTYPE;
  v_leadership_payload jsonb;
  v_internal_payload   jsonb;
  v_default_featured   uuid[];
  v_valid_deliv_ids    uuid[];
  v_merged_featured    uuid[];
  v_snapshot_id        uuid;
  v_is_new             boolean := false;
BEGIN
  IF COALESCE(public.current_user_role(), '') NOT IN ('admin', 'editor') THEN
    RAISE EXCEPTION 'Forbidden: admin or editor role required' USING ERRCODE = '42501';
  END IF;

  v_week_key := COALESCE(NULLIF(trim(p_week_key), ''), to_char(v_today_bkk, 'IYYY-"W"IW'));
  IF v_week_key !~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$' THEN
    RAISE EXCEPTION 'Invalid ISO week_key format: %', v_week_key USING ERRCODE = '22023';
  END IF;

  v_week_start := to_date(v_week_key || '-1', 'IYYY-"W"IW-ID');
  -- Guard against non-existent W53 in 52-week ISO years
  IF to_char(v_week_start, 'IYYY-"W"IW') <> v_week_key THEN
    RAISE EXCEPTION 'ISO week % does not exist in calendar', v_week_key USING ERRCODE = '22023';
  END IF;
  v_week_end := v_week_start + 6;

  IF v_week_start > v_curr_week_start THEN
    RAISE EXCEPTION 'Cannot prepare draft for future ISO week %', v_week_key USING ERRCODE = '22023';
  END IF;

  IF v_week_start < (v_curr_week_start - 7) THEN
    RAISE EXCEPTION 'Drafts may only be prepared for the current or immediately preceding ISO week (requested: %)', v_week_key
      USING ERRCODE = '22023';
  END IF;

  -- Cutoff window: Sunday 23:59:59.999+07 for past weeks; exact now() for current ISO week
  IF v_week_end < v_today_bkk THEN
    v_cutoff_at := ((v_week_end + 1)::timestamp AT TIME ZONE 'Asia/Bangkok') - interval '1 millisecond';
  ELSE
    v_cutoff_at := now();
  END IF;

  -- Serialize concurrent draft preparations for the same week_key
  PERFORM pg_advisory_xact_lock(hashtext('cadence:weekly_snapshot:' || v_week_key));

  SELECT * INTO v_existing
  FROM public.weekly_snapshots
  WHERE week_key = v_week_key
  FOR UPDATE;

  IF FOUND AND v_existing.status = 'published' THEN
    RAISE EXCEPTION 'Weekly snapshot % is already published', v_week_key USING ERRCODE = '23505';
  END IF;

  -- Build both payloads cleanly separated by visibility (zero side effects on live tables)
  SELECT leadership_payload, internal_payload
  INTO v_leadership_payload, v_internal_payload
  FROM public._build_snapshot_payloads(v_week_key, v_week_start, v_week_end, v_cutoff_at);

  SELECT COALESCE(array_agg((d->>'id')::uuid), '{}')
  INTO v_valid_deliv_ids
  FROM jsonb_array_elements(COALESCE(v_leadership_payload->'deliverables', '[]'::jsonb)) d;

  SELECT COALESCE(array_agg((d->>'id')::uuid), '{}')
  INTO v_default_featured
  FROM jsonb_array_elements(COALESCE(v_leadership_payload->'deliverables', '[]'::jsonb)) d
  WHERE (d->>'is_featured')::boolean = true;

  IF v_existing.id IS NULL THEN
    v_is_new := true;
    INSERT INTO public.weekly_snapshots (
      week_key, week_start, week_end, cutoff_at, status,
      headline, featured_deliverable_ids, leadership_payload, created_by
    )
    VALUES (
      v_week_key, v_week_start, v_week_end, v_cutoff_at, 'draft',
      '', v_default_featured, v_leadership_payload, auth.uid()
    )
    RETURNING id INTO v_snapshot_id;

    INSERT INTO public.snapshot_internal_notes (snapshot_id, notes, internal_payload, updated_by)
    VALUES (v_snapshot_id, '', v_internal_payload, auth.uid());
  ELSE
    v_snapshot_id := v_existing.id;
    -- Preserve already-picked featured IDs that remain valid, plus newly starred deliverables
    SELECT COALESCE(array_agg(DISTINCT fid), '{}')
    INTO v_merged_featured
    FROM unnest(v_existing.featured_deliverable_ids || v_default_featured) fid
    WHERE fid = ANY(v_valid_deliv_ids);

    -- Refresh payloads while preserving team's draft headline & internal notes
    UPDATE public.weekly_snapshots
    SET cutoff_at                = v_cutoff_at,
        leadership_payload       = v_leadership_payload,
        featured_deliverable_ids = v_merged_featured
    WHERE id = v_snapshot_id;

    INSERT INTO public.snapshot_internal_notes (snapshot_id, notes, internal_payload, updated_by)
    VALUES (v_snapshot_id, '', v_internal_payload, auth.uid())
    ON CONFLICT (snapshot_id) DO UPDATE
    SET internal_payload = EXCLUDED.internal_payload,
        updated_by       = auth.uid();
  END IF;

  RETURN jsonb_build_object(
    'snapshot_id',     v_snapshot_id,
    'week_key',        v_week_key,
    'week_start',      v_week_start,
    'week_end',        v_week_end,
    'cutoff_at',       v_cutoff_at,
    'is_new',          v_is_new,
    'summary_metrics', v_leadership_payload->'summary_metrics'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_weekly_draft(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prepare_weekly_draft(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. RPC (b): public.publish_weekly_snapshot(p_snapshot_id uuid)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.publish_weekly_snapshot(p_snapshot_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today_bkk           date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_snap                public.weekly_snapshots%ROWTYPE;
  v_cutoff_at           timestamptz;
  v_leadership_payload  jsonb;
  v_internal_payload    jsonb;
  v_valid_deliv_ids     uuid[];
  v_clean_featured      uuid[];
  v_published_at        timestamptz := now();
  v_captured_tasks      integer := 0;
  v_captured_issues     integer := 0;
  v_captured_delivs     integer := 0;
  v_carried_tasks       integer := 0;
  v_carried_issues      integer := 0;
BEGIN
  IF COALESCE(public.current_user_role(), '') NOT IN ('admin', 'editor') THEN
    RAISE EXCEPTION 'Forbidden: admin or editor role required' USING ERRCODE = '42501';
  END IF;

  -- Global publish lock prevents concurrent publishes racing over delta capture / carry-over
  PERFORM pg_advisory_xact_lock(hashtext('cadence:publish_weekly_snapshot'));

  SELECT * INTO v_snap
  FROM public.weekly_snapshots
  WHERE id = p_snapshot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Weekly snapshot % not found', p_snapshot_id USING ERRCODE = 'P0002';
  END IF;

  IF v_snap.status = 'published' THEN
    RAISE EXCEPTION 'Weekly snapshot % is already published', v_snap.week_key USING ERRCODE = '22023';
  END IF;

  IF length(trim(COALESCE(v_snap.headline, ''))) < 5 THEN
    RAISE EXCEPTION 'Weekly headline must be at least 5 characters before publishing' USING ERRCODE = '22023';
  END IF;

  IF v_snap.week_end < v_today_bkk THEN
    v_cutoff_at := ((v_snap.week_end + 1)::timestamp AT TIME ZONE 'Asia/Bangkok') - interval '1 millisecond';
  ELSE
    v_cutoff_at := v_published_at;
  END IF;

  -- 1. Rebuild fresh payloads at exact publish cutoff (capturing pre-increment carry_over_count)
  SELECT leadership_payload, internal_payload
  INTO v_leadership_payload, v_internal_payload
  FROM public._build_snapshot_payloads(v_snap.week_key, v_snap.week_start, v_snap.week_end, v_cutoff_at);

  SELECT COALESCE(array_agg((d->>'id')::uuid), '{}')
  INTO v_valid_deliv_ids
  FROM jsonb_array_elements(COALESCE(v_leadership_payload->'deliverables', '[]'::jsonb)) d;

  SELECT COALESCE(array_agg(fid), '{}')
  INTO v_clean_featured
  FROM unnest(v_snap.featured_deliverable_ids) fid
  WHERE fid = ANY(v_valid_deliv_ids);

  -- 2. Freeze internal_payload BEFORE flipping parent status to 'published'
  INSERT INTO public.snapshot_internal_notes (snapshot_id, notes, internal_payload, updated_by)
  VALUES (p_snapshot_id, '', v_internal_payload, auth.uid())
  ON CONFLICT (snapshot_id) DO UPDATE
  SET internal_payload = EXCLUDED.internal_payload,
      updated_by       = auth.uid();

  -- 3. Freeze leadership_payload & mark published (authorize transition via transaction-local GUC)
  PERFORM set_config('cadence.allow_snapshot_publish', 'true', true);
  UPDATE public.weekly_snapshots
  SET cutoff_at                = v_cutoff_at,
      leadership_payload       = v_leadership_payload,
      featured_deliverable_ids = v_clean_featured,
      status                   = 'published',
      published_by             = auth.uid(),
      published_at             = v_published_at
  WHERE id = p_snapshot_id;

  -- 4. Stamp delta capture on finished tasks, resolved issues, and deliverables
  UPDATE public.tasks t
  SET captured_in_snapshot_id = p_snapshot_id
  FROM public.workstreams w
  WHERE t.workstream_id = w.id
    AND w.status IN ('active', 'maintenance')
    AND t.status = 'done'
    AND t.captured_in_snapshot_id IS NULL
    AND t.completed_at <= v_cutoff_at;
  GET DIAGNOSTICS v_captured_tasks = ROW_COUNT;

  UPDATE public.issues i
  SET captured_in_snapshot_id = p_snapshot_id
  FROM public.workstreams w
  WHERE i.workstream_id = w.id
    AND w.status IN ('active', 'maintenance')
    AND i.status = 'resolved'
    AND i.captured_in_snapshot_id IS NULL
    AND i.resolved_at <= v_cutoff_at;
  GET DIAGNOSTICS v_captured_issues = ROW_COUNT;

  UPDATE public.deliverables d
  SET captured_in_snapshot_id = p_snapshot_id
  FROM public.workstreams w
  WHERE d.workstream_id = w.id
    AND w.status IN ('active', 'maintenance')
    AND d.captured_in_snapshot_id IS NULL
    AND ((d.created_at <= v_cutoff_at AND d.week_key <= v_snap.week_key) OR d.week_key = v_snap.week_key);
  GET DIAGNOSTICS v_captured_delivs = ROW_COUNT;

  -- 5. Increment carry_over_count ONLY on committed active work (never backlog/done/resolved/archived)
  UPDATE public.tasks t
  SET carry_over_count      = t.carry_over_count + 1,
      last_carried_week_key = v_snap.week_key
  FROM public.workstreams w
  WHERE t.workstream_id = w.id
    AND w.status IN ('active', 'maintenance')
    AND t.status IN ('todo', 'in_progress', 'blocked')
    AND t.created_at <= v_cutoff_at
    AND t.last_carried_week_key IS DISTINCT FROM v_snap.week_key;
  GET DIAGNOSTICS v_carried_tasks = ROW_COUNT;

  UPDATE public.issues i
  SET carry_over_count      = i.carry_over_count + 1,
      last_carried_week_key = v_snap.week_key
  FROM public.workstreams w
  WHERE i.workstream_id = w.id
    AND w.status IN ('active', 'maintenance')
    AND i.status IN ('open', 'in_progress')
    AND i.opened_at <= v_cutoff_at
    AND i.last_carried_week_key IS DISTINCT FROM v_snap.week_key;
  GET DIAGNOSTICS v_carried_issues = ROW_COUNT;

  RETURN jsonb_build_object(
    'snapshot_id',           p_snapshot_id,
    'week_key',              v_snap.week_key,
    'published_at',          v_published_at,
    'cutoff_at',             v_cutoff_at,
    'captured_tasks',        v_captured_tasks,
    'captured_issues',       v_captured_issues,
    'captured_deliverables', v_captured_delivs,
    'carried_tasks',         v_carried_tasks,
    'carried_issues',        v_carried_issues
  );
END;
$$;

REVOKE ALL ON FUNCTION public.publish_weekly_snapshot(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_weekly_snapshot(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. RPC (c): public.clone_cycle(p_source_cycle_id, p_new_name, p_deactivate_source)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clone_cycle(
  p_source_cycle_id   uuid,
  p_new_name          text,
  p_deactivate_source boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_src            public.cycle_definitions%ROWTYPE;
  v_ws_status      text;
  v_clean_name     text := trim(COALESCE(p_new_name, ''));
  v_first_stage_id text;
  v_next_sort      integer;
  v_new_cycle_id   uuid;
  v_cloned_count   integer := 0;
BEGIN
  IF COALESCE(public.current_user_role(), '') NOT IN ('admin', 'editor') THEN
    RAISE EXCEPTION 'Forbidden: admin or editor role required' USING ERRCODE = '42501';
  END IF;

  IF length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'new_name must not be blank' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_src
  FROM public.cycle_definitions
  WHERE id = p_source_cycle_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source cycle % not found', p_source_cycle_id USING ERRCODE = 'P0002';
  END IF;

  SELECT status INTO v_ws_status FROM public.workstreams WHERE id = v_src.workstream_id;
  IF v_ws_status = 'archived' THEN
    RAISE EXCEPTION 'Cannot clone a cycle on an archived workstream' USING ERRCODE = '22023';
  END IF;

  SELECT s->>'id'
  INTO v_first_stage_id
  FROM jsonb_array_elements(v_src.stages) s
  ORDER BY COALESCE((s->>'order')::int, 0) ASC
  LIMIT 1;

  IF v_first_stage_id IS NULL THEN
    RAISE EXCEPTION 'Source cycle % has no valid stages', p_source_cycle_id USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(MAX(sort_order), 0) + 1
  INTO v_next_sort
  FROM public.cycle_definitions
  WHERE workstream_id = v_src.workstream_id;

  INSERT INTO public.cycle_definitions (workstream_id, name, stages, is_active, sort_order)
  VALUES (v_src.workstream_id, v_clean_name, v_src.stages, true, v_next_sort)
  RETURNING id INTO v_new_cycle_id;

  INSERT INTO public.cycle_entities (
    cycle_id, workstream_id, display_name, alias_code,
    current_stage_id, reconciliation_status,
    last_checked_at, checked_by, variance_note,
    owner_id, due_date, external_link, visibility, sort_order
  )
  SELECT
    v_new_cycle_id, e.workstream_id, e.display_name, e.alias_code,
    v_first_stage_id, 'not_checked',
    NULL, NULL, NULL,
    e.owner_id, NULL, NULL, e.visibility, e.sort_order
  FROM public.cycle_entities e
  WHERE e.cycle_id = p_source_cycle_id
  ORDER BY e.sort_order ASC, e.alias_code ASC;

  GET DIAGNOSTICS v_cloned_count = ROW_COUNT;

  IF p_deactivate_source THEN
    UPDATE public.cycle_definitions SET is_active = false WHERE id = p_source_cycle_id;
  END IF;

  RETURN jsonb_build_object(
    'new_cycle_id',        v_new_cycle_id,
    'workstream_id',       v_src.workstream_id,
    'name',                v_clean_name,
    'initial_stage_id',    v_first_stage_id,
    'cloned_entity_count', v_cloned_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clone_cycle(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clone_cycle(uuid, text, boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. RPC (d): public.ensure_weekly_routine_run(p_template_id, p_week_key)
--    SECURITY INVOKER (executes strictly under caller's RLS) + admin/editor guard
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_weekly_routine_run(
  p_template_id uuid,
  p_week_key    text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today_bkk   date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_week_key    text;
  v_week_start  date;
  v_tpl         public.routine_templates%ROWTYPE;
  v_ws_status   text;
  v_step_states jsonb;
  v_run_id      uuid;
BEGIN
  IF COALESCE(public.current_user_role(), '') NOT IN ('admin', 'editor') THEN
    RAISE EXCEPTION 'Forbidden: admin or editor role required' USING ERRCODE = '42501';
  END IF;

  v_week_key := COALESCE(NULLIF(trim(p_week_key), ''), to_char(v_today_bkk, 'IYYY-"W"IW'));
  IF v_week_key !~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$' THEN
    RAISE EXCEPTION 'Invalid ISO week_key format: %', v_week_key USING ERRCODE = '22023';
  END IF;

  v_week_start := to_date(v_week_key || '-1', 'IYYY-"W"IW-ID');
  IF to_char(v_week_start, 'IYYY-"W"IW') <> v_week_key THEN
    RAISE EXCEPTION 'ISO week % does not exist in calendar', v_week_key USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tpl
  FROM public.routine_templates
  WHERE id = p_template_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Routine template % not found', p_template_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_tpl.is_active THEN
    RAISE EXCEPTION 'Cannot initialize routine run for inactive template %', p_template_id USING ERRCODE = '22023';
  END IF;

  SELECT status INTO v_ws_status FROM public.workstreams WHERE id = v_tpl.workstream_id;
  IF v_ws_status = 'archived' THEN
    RAISE EXCEPTION 'Cannot initialize routine run on an archived workstream' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'step_id',     s->>'id',
    'order',       COALESCE((s->>'order')::int, 0),
    'title',       s->>'title',
    'is_required', COALESCE((s->>'is_required')::boolean, true),
    'checked',     false,
    'checked_at',  NULL,
    'checked_by',  NULL
  ) ORDER BY COALESCE((s->>'order')::int, 0)), '[]'::jsonb)
  INTO v_step_states
  FROM jsonb_array_elements(v_tpl.steps) s;

  INSERT INTO public.routine_runs (
    template_id, workstream_id, week_key, status, step_states, visibility
  )
  VALUES (
    p_template_id, v_tpl.workstream_id, v_week_key, 'pending', v_step_states, 'leadership_visible'
  )
  ON CONFLICT (template_id, week_key) DO NOTHING
  RETURNING id INTO v_run_id;

  IF v_run_id IS NULL THEN
    SELECT id INTO v_run_id
    FROM public.routine_runs
    WHERE template_id = p_template_id
      AND week_key = v_week_key;
  END IF;

  RETURN v_run_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_weekly_routine_run(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_weekly_routine_run(uuid, text) TO authenticated;
