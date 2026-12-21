-- ============================================================================
-- Cadence — Migration 0001: Initial 15-Table Schema, Constraints, Indexes & Triggers
-- Companion Spec: docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md
-- Invariants:
--   * ZERO financial / baht / currency columns anywhere in the schema
--   * Locked User Decision #2: workspace_settings.viewer_default_landing = 'latest_published'
--   * tasks.status separates 'backlog' (never carries over) from active weekly scope
--   * Delta-based capture via captured_in_snapshot_id + last_carried_week_key idempotency
--   * Immutable post-publish snapshots (headline & featured_deliverable_ids editable only)
--   * comments_followup_visibility_chk + trg_action_items_lifecycle block internal leaks
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Shared Utility Trigger Function: updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. public.profiles
-- ============================================================================
CREATE TABLE public.profiles (
  id           uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email        text NOT NULL UNIQUE,
  full_name    text NOT NULL CHECK (length(trim(full_name)) > 0),
  role         text NOT NULL DEFAULT 'viewer'
                 CHECK (role IN ('admin', 'editor', 'viewer')),
  viewer_tier  text NULL
                 CHECK (viewer_tier IN ('manager', 'head_of_procurement')),
  default_view text NOT NULL DEFAULT 'operational'
                 CHECK (default_view IN ('operational', 'executive')),
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_viewer_tier_role_chk
    CHECK (
      (role = 'viewer' AND viewer_tier IS NOT NULL)
      OR (role IN ('admin', 'editor') AND viewer_tier IS NULL)
    )
);

CREATE INDEX idx_profiles_role_active ON public.profiles (role, is_active);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Active user role lookup (declared immediately after profiles so triggers & RLS can reference it)
-- Deactivated users (is_active = false) immediately resolve to NULL, revoking all DB access even with a live JWT.
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND is_active = true;
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

-- ============================================================================
-- 2. public.workspace_settings (Singleton Row, id = 1)
-- ============================================================================
CREATE TABLE public.workspace_settings (
  id                     smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  workspace_name         text NOT NULL DEFAULT 'Cadence'
                           CHECK (length(trim(workspace_name)) > 0),
  weekly_meeting_day     smallint NOT NULL DEFAULT 5
                           CHECK (weekly_meeting_day BETWEEN 0 AND 6), -- 0=Sun, 1=Mon ... 5=Fri, 6=Sat
  default_mask_aliases   boolean NOT NULL DEFAULT true,
  viewer_default_landing text NOT NULL DEFAULT 'latest_published'
                           CHECK (viewer_default_landing = 'latest_published'), -- Locked User Decision (Option A)
  updated_by             uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_workspace_settings_updated_at
  BEFORE UPDATE ON public.workspace_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. public.workstreams
-- ============================================================================
CREATE TABLE public.workstreams (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             text NOT NULL UNIQUE
                     CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name             text NOT NULL CHECK (length(trim(name)) > 0),
  description      text NOT NULL DEFAULT '',
  status           text NOT NULL DEFAULT 'active'
                     CHECK (status IN ('active', 'maintenance', 'archived')),
  health           text NOT NULL DEFAULT 'on_track'
                     CHECK (health IN ('on_track', 'at_risk', 'blocked')),
  current_phase    text NOT NULL DEFAULT '',
  progress_percent smallint NOT NULL DEFAULT 0
                     CHECK (progress_percent BETWEEN 0 AND 100),
  owner_id         uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  enabled_modules  jsonb NOT NULL DEFAULT '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": false}'::jsonb
                     CHECK (
                       jsonb_typeof(enabled_modules) = 'object'
                       AND jsonb_typeof(enabled_modules->'milestones') = 'boolean'
                       AND jsonb_typeof(enabled_modules->'issues') = 'boolean'
                       AND jsonb_typeof(enabled_modules->'weekly_routine') = 'boolean'
                       AND jsonb_typeof(enabled_modules->'cycle_matrix') = 'boolean'
                     ),
  primary_link     text NULL CHECK (primary_link IS NULL OR primary_link ~* '^https?://'),
  sort_order       integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workstreams_status_sort ON public.workstreams (status, sort_order);

CREATE TRIGGER trg_workstreams_updated_at
  BEFORE UPDATE ON public.workstreams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. public.weekly_snapshots
-- ============================================================================
CREATE TABLE public.weekly_snapshots (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_key                 text NOT NULL UNIQUE
                             CHECK (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  week_start               date NOT NULL CHECK (EXTRACT(ISODOW FROM week_start) = 1),
  week_end                 date NOT NULL,
  cutoff_at                timestamptz NOT NULL,
  status                   text NOT NULL DEFAULT 'draft'
                             CHECK (status IN ('draft', 'published')),
  headline                 text NOT NULL DEFAULT '',
  featured_deliverable_ids uuid[] NOT NULL DEFAULT '{}',
  leadership_payload       jsonb NOT NULL DEFAULT '{}'::jsonb
                             CHECK (jsonb_typeof(leadership_payload) = 'object'),
  created_by               uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_by             uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at             timestamptz NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT weekly_snapshots_week_span_chk CHECK (week_end = week_start + 6),
  CONSTRAINT weekly_snapshots_publish_state_chk
    CHECK (
      (status = 'draft' AND published_at IS NULL)
      OR (status = 'published' AND published_at IS NOT NULL)
    )
);

CREATE INDEX idx_weekly_snapshots_status_week ON public.weekly_snapshots (status, week_start DESC);

CREATE TRIGGER trg_weekly_snapshots_updated_at
  BEFORE UPDATE ON public.weekly_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. public.snapshot_internal_notes (RLS-Locked to admin/editor ONLY)
-- ============================================================================
CREATE TABLE public.snapshot_internal_notes (
  snapshot_id      uuid PRIMARY KEY REFERENCES public.weekly_snapshots(id) ON DELETE CASCADE,
  notes            text NOT NULL DEFAULT '',
  internal_payload jsonb NOT NULL DEFAULT '{}'::jsonb
                     CHECK (jsonb_typeof(internal_payload) = 'object'),
  updated_by       uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_snapshot_internal_notes_updated_at
  BEFORE UPDATE ON public.snapshot_internal_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. public.milestones
-- ============================================================================
CREATE TABLE public.milestones (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id    uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  title            text NOT NULL CHECK (length(trim(title)) > 0),
  description      text NOT NULL DEFAULT '',
  target_date      date NULL,
  progress_percent smallint NOT NULL DEFAULT 0
                     CHECK (progress_percent BETWEEN 0 AND 100),
  manual_progress  boolean NOT NULL DEFAULT false,
  status           text NOT NULL DEFAULT 'planned'
                     CHECK (status IN ('planned', 'in_progress', 'completed')),
  sort_order       integer NOT NULL DEFAULT 0,
  visibility       text NOT NULL DEFAULT 'leadership_visible'
                     CHECK (visibility IN ('team_internal', 'leadership_visible')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_milestones_workstream_sort ON public.milestones (workstream_id, sort_order);
CREATE INDEX idx_milestones_visibility ON public.milestones (visibility);

CREATE TRIGGER trg_milestones_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 7. public.tasks (Separates 'backlog' from active weekly committed work)
-- ============================================================================
CREATE TABLE public.tasks (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id           uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  milestone_id            uuid NULL REFERENCES public.milestones(id) ON DELETE SET NULL,
  title                   text NOT NULL CHECK (length(trim(title)) > 0),
  description             text NOT NULL DEFAULT '',
  status                  text NOT NULL DEFAULT 'todo'
                            CHECK (status IN ('backlog', 'todo', 'in_progress', 'blocked', 'done')),
  owner_id                uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date                date NULL,
  completed_at            timestamptz NULL,
  carry_over_count        integer NOT NULL DEFAULT 0 CHECK (carry_over_count >= 0),
  last_carried_week_key   text NULL
                            CHECK (last_carried_week_key IS NULL OR last_carried_week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  captured_in_snapshot_id uuid NULL REFERENCES public.weekly_snapshots(id) ON DELETE SET NULL,
  visibility              text NOT NULL DEFAULT 'leadership_visible'
                            CHECK (visibility IN ('team_internal', 'leadership_visible')),
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tasks_completed_at_chk
    CHECK ((status = 'done' AND completed_at IS NOT NULL) OR (status <> 'done' AND completed_at IS NULL))
);

CREATE INDEX idx_tasks_workstream_status ON public.tasks (workstream_id, status);
CREATE INDEX idx_tasks_milestone ON public.tasks (milestone_id) WHERE milestone_id IS NOT NULL;
CREATE INDEX idx_tasks_uncaptured_done ON public.tasks (workstream_id, completed_at)
  WHERE status = 'done' AND captured_in_snapshot_id IS NULL;
CREATE INDEX idx_tasks_active_carryover ON public.tasks (workstream_id, status)
  WHERE status IN ('todo', 'in_progress', 'blocked');
CREATE INDEX idx_tasks_visibility ON public.tasks (visibility);

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. public.issues
-- ============================================================================
CREATE TABLE public.issues (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id           uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  title                   text NOT NULL CHECK (length(trim(title)) > 0),
  description             text NOT NULL DEFAULT '',
  category                text NOT NULL DEFAULT 'bug'
                            CHECK (category IN ('bug', 'data_quality', 'dependency', 'scope_change')),
  severity                text NOT NULL DEFAULT 'medium'
                            CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  waiting_on              text NOT NULL DEFAULT '',
  status                  text NOT NULL DEFAULT 'open'
                            CHECK (status IN ('open', 'in_progress', 'resolved')),
  owner_id                uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  opened_at               timestamptz NOT NULL DEFAULT now(),
  resolved_at             timestamptz NULL,
  resolution_note         text NOT NULL DEFAULT '',
  carry_over_count        integer NOT NULL DEFAULT 0 CHECK (carry_over_count >= 0),
  last_carried_week_key   text NULL
                            CHECK (last_carried_week_key IS NULL OR last_carried_week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  captured_in_snapshot_id uuid NULL REFERENCES public.weekly_snapshots(id) ON DELETE SET NULL,
  visibility              text NOT NULL DEFAULT 'leadership_visible'
                            CHECK (visibility IN ('team_internal', 'leadership_visible')),
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT issues_resolved_at_chk
    CHECK ((status = 'resolved' AND resolved_at IS NOT NULL) OR (status <> 'resolved' AND resolved_at IS NULL))
);

CREATE INDEX idx_issues_workstream_status ON public.issues (workstream_id, status);
CREATE INDEX idx_issues_uncaptured_resolved ON public.issues (workstream_id, resolved_at)
  WHERE status = 'resolved' AND captured_in_snapshot_id IS NULL;
CREATE INDEX idx_issues_open_severity ON public.issues (severity, opened_at)
  WHERE status IN ('open', 'in_progress');
CREATE INDEX idx_issues_visibility ON public.issues (visibility);

CREATE TRIGGER trg_issues_updated_at
  BEFORE UPDATE ON public.issues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 9. public.deliverables (Private storage paths only — never public URLs)
-- ============================================================================
CREATE TABLE public.deliverables (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id           uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  title                   text NOT NULL CHECK (length(trim(title)) > 0),
  caption                 text NOT NULL DEFAULT '',
  deliverable_type        text NOT NULL
                            CHECK (deliverable_type IN ('screenshot', 'before_after', 'link')),
  image_path              text NULL
                            CHECK (image_path IS NULL OR image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$'),
  before_image_path       text NULL
                            CHECK (before_image_path IS NULL OR before_image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$'),
  external_url            text NULL CHECK (external_url IS NULL OR external_url ~* '^https?://'),
  week_key                text NOT NULL
                            CHECK (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  is_featured             boolean NOT NULL DEFAULT false,
  captured_in_snapshot_id uuid NULL REFERENCES public.weekly_snapshots(id) ON DELETE SET NULL,
  visibility              text NOT NULL DEFAULT 'leadership_visible'
                            CHECK (visibility IN ('team_internal', 'leadership_visible')),
  created_by              uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deliverables_type_fields_chk
    CHECK (
      (deliverable_type = 'screenshot'   AND image_path IS NOT NULL AND before_image_path IS NULL)
      OR (deliverable_type = 'before_after' AND image_path IS NOT NULL AND before_image_path IS NOT NULL)
      OR (deliverable_type = 'link'      AND external_url IS NOT NULL AND image_path IS NULL AND before_image_path IS NULL)
    )
);

CREATE INDEX idx_deliverables_workstream_created ON public.deliverables (workstream_id, created_at DESC);
CREATE INDEX idx_deliverables_week_featured ON public.deliverables (week_key, is_featured);
CREATE INDEX idx_deliverables_uncaptured ON public.deliverables (workstream_id, created_at)
  WHERE captured_in_snapshot_id IS NULL;
CREATE INDEX idx_deliverables_visibility ON public.deliverables (visibility);

CREATE TRIGGER trg_deliverables_updated_at
  BEFORE UPDATE ON public.deliverables
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 10. public.routine_templates
-- ============================================================================
CREATE TABLE public.routine_templates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (length(trim(name)) > 0),
  -- Ordered elements: {"id": "proc_step_1", "order": 1, "title": "...", "is_required": true}
  steps         jsonb NOT NULL DEFAULT '[]'::jsonb
                  CHECK (jsonb_typeof(steps) = 'array'),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_routine_templates_workstream_active ON public.routine_templates (workstream_id, is_active);

CREATE TRIGGER trg_routine_templates_updated_at
  BEFORE UPDATE ON public.routine_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 11. public.routine_runs
-- ============================================================================
CREATE TABLE public.routine_runs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id   uuid NOT NULL REFERENCES public.routine_templates(id) ON DELETE CASCADE,
  workstream_id uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  week_key      text NOT NULL
                  CHECK (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  status        text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'completed', 'completed_with_issues', 'skipped')),
  -- Self-contained step snapshot copied from routine_templates.steps on run creation:
  -- [{"step_id": "proc_step_1", "order": 1, "title": "...", "is_required": true, "checked": false, "checked_at": null, "checked_by": null}]
  step_states   jsonb NOT NULL DEFAULT '[]'::jsonb
                  CHECK (jsonb_typeof(step_states) = 'array'),
  notes         text NOT NULL DEFAULT '',
  performed_by  uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  completed_at  timestamptz NULL,
  visibility    text NOT NULL DEFAULT 'leadership_visible'
                  CHECK (visibility IN ('team_internal', 'leadership_visible')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, week_key),
  CONSTRAINT routine_runs_exception_notes_chk
    CHECK (status NOT IN ('completed_with_issues', 'skipped') OR length(trim(notes)) >= 5)
);

CREATE INDEX idx_routine_runs_workstream_week ON public.routine_runs (workstream_id, week_key DESC);
CREATE INDEX idx_routine_runs_visibility ON public.routine_runs (visibility);

CREATE TRIGGER trg_routine_runs_updated_at
  BEFORE UPDATE ON public.routine_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 12. public.cycle_definitions
-- ============================================================================
CREATE TABLE public.cycle_definitions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (length(trim(name)) > 0), -- e.g. 'Q4 2026'
  -- Ordered elements: {"id": "stage_1", "order": 1, "label": "รอไฟล์ Excel", "short_label": "รอไฟล์", "counts_as_ready_for_head": false, "is_terminal": false}
  stages        jsonb NOT NULL
                  CHECK (jsonb_typeof(stages) = 'array' AND jsonb_array_length(stages) >= 1),
  is_active     boolean NOT NULL DEFAULT true,
  sort_order    integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workstream_id, name)
);

CREATE INDEX idx_cycle_definitions_workstream_active ON public.cycle_definitions (workstream_id, is_active, sort_order);

CREATE TRIGGER trg_cycle_definitions_updated_at
  BEFORE UPDATE ON public.cycle_definitions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 13. public.cycle_entities (ZERO Financial / Baht Columns)
-- ============================================================================
CREATE TABLE public.cycle_entities (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id              uuid NOT NULL REFERENCES public.cycle_definitions(id) ON DELETE CASCADE,
  workstream_id         uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  display_name          text NOT NULL CHECK (length(trim(display_name)) > 0),
  alias_code            text NOT NULL CHECK (length(trim(alias_code)) > 0),
  current_stage_id      text NOT NULL CHECK (length(trim(current_stage_id)) > 0),
  reconciliation_status text NOT NULL DEFAULT 'not_checked'
                          CHECK (reconciliation_status IN ('not_checked', 'matched', 'mismatch')),
  last_checked_at       timestamptz NULL,
  checked_by            uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  variance_note         text NULL, -- Qualitative operational note ONLY; no monetary/baht values
  owner_id              uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date              date NULL,
  external_link         text NULL CHECK (external_link IS NULL OR external_link ~* '^https?://'),
  visibility            text NOT NULL DEFAULT 'leadership_visible'
                          CHECK (visibility IN ('team_internal', 'leadership_visible')),
  sort_order            integer NOT NULL DEFAULT 0,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, alias_code),
  CONSTRAINT cycle_entities_mismatch_note_chk
    CHECK (reconciliation_status <> 'mismatch' OR length(trim(COALESCE(variance_note, ''))) > 0)
);

CREATE INDEX idx_cycle_entities_cycle_sort ON public.cycle_entities (cycle_id, sort_order);
CREATE INDEX idx_cycle_entities_workstream ON public.cycle_entities (workstream_id);
CREATE INDEX idx_cycle_entities_visibility ON public.cycle_entities (visibility);

CREATE TRIGGER trg_cycle_entities_updated_at
  BEFORE UPDATE ON public.cycle_entities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 14. public.comments (Declared before action_items for source_comment_id FK)
-- ============================================================================
CREATE TABLE public.comments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type      text NOT NULL
                     CHECK (target_type IN ('snapshot', 'workstream', 'task', 'issue', 'deliverable')),
  target_id        uuid NOT NULL,
  author_id        uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  body             text NOT NULL CHECK (length(trim(body)) > 0),
  is_followup_flag boolean NOT NULL DEFAULT false,
  is_resolved      boolean NOT NULL DEFAULT false,
  visibility       text NOT NULL DEFAULT 'leadership_visible'
                     CHECK (visibility IN ('team_internal', 'leadership_visible')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comments_followup_visibility_chk
    CHECK (NOT is_followup_flag OR visibility = 'leadership_visible')
);

CREATE INDEX idx_comments_target ON public.comments (target_type, target_id, created_at ASC);
CREATE INDEX idx_comments_visibility ON public.comments (visibility);
CREATE INDEX idx_comments_author ON public.comments (author_id);

CREATE TRIGGER trg_comments_updated_at
  BEFORE UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 15. public.action_items
-- ============================================================================
CREATE TABLE public.action_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id       uuid NULL REFERENCES public.weekly_snapshots(id) ON DELETE SET NULL,
  workstream_id     uuid NULL REFERENCES public.workstreams(id) ON DELETE SET NULL,
  source_comment_id uuid NULL REFERENCES public.comments(id) ON DELETE SET NULL,
  title             text NOT NULL CHECK (length(trim(title)) > 0),
  raised_by_label   text NOT NULL DEFAULT '',
  owner_id          uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_week          text NULL
                      CHECK (due_week IS NULL OR due_week ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  status            text NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open', 'done')),
  created_by        uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz NULL,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT action_items_resolved_at_chk
    CHECK ((status = 'done' AND resolved_at IS NOT NULL) OR (status = 'open' AND resolved_at IS NULL))
);

CREATE INDEX idx_action_items_status_created ON public.action_items (status, created_at DESC);
CREATE INDEX idx_action_items_snapshot ON public.action_items (snapshot_id) WHERE snapshot_id IS NOT NULL;
CREATE INDEX idx_action_items_workstream ON public.action_items (workstream_id) WHERE workstream_id IS NOT NULL;
CREATE INDEX idx_action_items_source_comment ON public.action_items (source_comment_id) WHERE source_comment_id IS NOT NULL;

CREATE TRIGGER trg_action_items_updated_at
  BEFORE UPDATE ON public.action_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- Integrity, State-Maintenance & Immutability Triggers (9 Domain Guards)
-- ============================================================================

-- 1. Tasks: auto-maintain completed_at & clear captured_in_snapshot_id on reopen; validate milestone workstream match
CREATE OR REPLACE FUNCTION public.trg_tasks_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_milestone_ws uuid;
BEGIN
  IF NEW.milestone_id IS NOT NULL THEN
    SELECT workstream_id INTO v_milestone_ws FROM public.milestones WHERE id = NEW.milestone_id;
    IF v_milestone_ws IS DISTINCT FROM NEW.workstream_id THEN
      RAISE EXCEPTION 'milestone_id must belong to the same workstream_id' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status = 'done' THEN
    NEW.completed_at := COALESCE(NEW.completed_at, now());
  ELSE
    NEW.completed_at := NULL;
    IF TG_OP = 'UPDATE' AND OLD.status = 'done' THEN
      -- Re-opened task can be captured again upon future completion without altering past frozen snapshots
      NEW.captured_in_snapshot_id := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tasks_before_write
  BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_tasks_lifecycle();

-- 2. Milestones: auto-recompute progress_percent from linked tasks when manual_progress = false (resets to 0 when v_total = 0)
CREATE OR REPLACE FUNCTION public.recompute_milestone_progress(p_milestone_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total integer;
  v_done  integer;
BEGIN
  IF p_milestone_id IS NULL THEN RETURN; END IF;

  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'done')
  INTO v_total, v_done
  FROM public.tasks
  WHERE milestone_id = p_milestone_id;

  IF v_total > 0 THEN
    UPDATE public.milestones
    SET progress_percent = ROUND(100.0 * v_done / v_total)::smallint
    WHERE id = p_milestone_id AND manual_progress = false;
  ELSE
    UPDATE public.milestones
    SET progress_percent = 0
    WHERE id = p_milestone_id AND manual_progress = false;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_milestone_progress(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.trg_tasks_sync_milestone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_milestone_progress(OLD.milestone_id);
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM public.recompute_milestone_progress(NEW.milestone_id);
  ELSE
    IF OLD.milestone_id IS DISTINCT FROM NEW.milestone_id THEN
      PERFORM public.recompute_milestone_progress(OLD.milestone_id);
    END IF;
    IF OLD.milestone_id IS DISTINCT FROM NEW.milestone_id OR OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.recompute_milestone_progress(NEW.milestone_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_tasks_after_milestone_sync
  AFTER INSERT OR UPDATE OR DELETE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_tasks_sync_milestone();

-- 3. Issues & Action Items: auto-maintain resolved_at, block team_internal source_comment_id leaks, sync follow-up resolution
CREATE OR REPLACE FUNCTION public.trg_issues_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'resolved' THEN
    NEW.resolved_at := COALESCE(NEW.resolved_at, now());
  ELSE
    NEW.resolved_at := NULL;
    IF TG_OP = 'UPDATE' AND OLD.status = 'resolved' THEN
      NEW.captured_in_snapshot_id := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_issues_before_write
  BEFORE INSERT OR UPDATE ON public.issues
  FOR EACH ROW EXECUTE FUNCTION public.trg_issues_lifecycle();

CREATE OR REPLACE FUNCTION public.trg_action_items_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_comment_vis text;
BEGIN
  -- Prevent team_internal comments from ever leaking into viewer-readable action_items
  IF NEW.source_comment_id IS NOT NULL THEN
    SELECT visibility INTO v_comment_vis
    FROM public.comments
    WHERE id = NEW.source_comment_id;

    IF v_comment_vis IS DISTINCT FROM 'leadership_visible' THEN
      RAISE EXCEPTION 'action_items.source_comment_id must reference a leadership_visible comment'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status = 'done' THEN
    NEW.resolved_at := COALESCE(NEW.resolved_at, now());
  ELSE
    NEW.resolved_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_action_items_before_write
  BEFORE INSERT OR UPDATE ON public.action_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_action_items_lifecycle();

CREATE OR REPLACE FUNCTION public.trg_action_items_sync_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.source_comment_id IS NOT NULL AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.comments
    SET is_resolved = (NEW.status = 'done')
    WHERE id = NEW.source_comment_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_action_items_after_status_sync
  AFTER UPDATE OF status ON public.action_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_action_items_sync_comment();

-- 4. Routine Runs & Cycle Definitions: validate workstream/stage references & auto-maintain completed_at
CREATE OR REPLACE FUNCTION public.trg_routine_runs_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_tpl_ws uuid;
BEGIN
  SELECT workstream_id INTO v_tpl_ws FROM public.routine_templates WHERE id = NEW.template_id;
  IF v_tpl_ws IS DISTINCT FROM NEW.workstream_id THEN
    RAISE EXCEPTION 'template_id must belong to the same workstream_id' USING ERRCODE = '23514';
  END IF;

  IF NEW.status IN ('completed', 'completed_with_issues') THEN
    NEW.completed_at := COALESCE(NEW.completed_at, now());
    NEW.performed_by := COALESCE(NEW.performed_by, auth.uid());
  ELSIF NEW.status = 'pending' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_routine_runs_before_write
  BEFORE INSERT OR UPDATE ON public.routine_runs
  FOR EACH ROW EXECUTE FUNCTION public.trg_routine_runs_lifecycle();

CREATE OR REPLACE FUNCTION public.trg_cycle_definitions_stage_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_orphan_stage text;
BEGIN
  IF NEW.stages IS DISTINCT FROM OLD.stages THEN
    SELECT ce.current_stage_id INTO v_orphan_stage
    FROM public.cycle_entities ce
    WHERE ce.cycle_id = NEW.id
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(NEW.stages) s
        WHERE s->>'id' = ce.current_stage_id
      )
    LIMIT 1;

    IF v_orphan_stage IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot remove stage % while cycle_entities still reference it', v_orphan_stage
        USING ERRCODE = '23503';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cycle_definitions_before_update
  BEFORE UPDATE OF stages ON public.cycle_definitions
  FOR EACH ROW EXECUTE FUNCTION public.trg_cycle_definitions_stage_guard();

-- 5. Cycle Entities: verify cycle/workstream & stage validity + auto-stamp reconciliation audit metadata
CREATE OR REPLACE FUNCTION public.trg_cycle_entities_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_cycle_ws uuid;
  v_stages   jsonb;
BEGIN
  SELECT workstream_id, stages INTO v_cycle_ws, v_stages
  FROM public.cycle_definitions
  WHERE id = NEW.cycle_id;

  IF v_cycle_ws IS DISTINCT FROM NEW.workstream_id THEN
    RAISE EXCEPTION 'cycle_id must belong to the same workstream_id' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_stages) s WHERE s->>'id' = NEW.current_stage_id
  ) THEN
    RAISE EXCEPTION 'Invalid current_stage_id % for cycle %', NEW.current_stage_id, NEW.cycle_id
      USING ERRCODE = '23514';
  END IF;

  IF NEW.reconciliation_status = 'not_checked' THEN
    NEW.last_checked_at := NULL;
    NEW.checked_by := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.last_checked_at := COALESCE(NEW.last_checked_at, now());
    NEW.checked_by := COALESCE(NEW.checked_by, auth.uid());
  ELSIF OLD.reconciliation_status IS DISTINCT FROM NEW.reconciliation_status
     OR OLD.variance_note IS DISTINCT FROM NEW.variance_note THEN
    IF NEW.last_checked_at IS NOT DISTINCT FROM OLD.last_checked_at THEN
      NEW.last_checked_at := now();
    END IF;
    IF NEW.checked_by IS NOT DISTINCT FROM OLD.checked_by THEN
      NEW.checked_by := COALESCE(auth.uid(), OLD.checked_by);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cycle_entities_before_write
  BEFORE INSERT OR UPDATE ON public.cycle_entities
  FOR EACH ROW EXECUTE FUNCTION public.trg_cycle_entities_lifecycle();

-- 6. Weekly Snapshots: atomic publish gate, post-publish immutability & featured_deliverable_ids subset validation
CREATE OR REPLACE FUNCTION public.trg_weekly_snapshots_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_valid_ids uuid[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'published' THEN
      RAISE EXCEPTION 'Published weekly snapshots are immutable and cannot be deleted'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  -- Block direct client INSERT of a published snapshot (allow auth.uid() IS NULL for postgres/service_role seed SQL)
  IF TG_OP = 'INSERT' AND NEW.status = 'published' AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Snapshots must be created as draft and published via publish_weekly_snapshot()'
      USING ERRCODE = '42501';
  END IF;

  -- Block direct status flip draft -> published bypassing publish_weekly_snapshot() RPC
  IF TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status = 'published'
     AND current_setting('cadence.allow_snapshot_publish', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Snapshots must be published atomically via publish_weekly_snapshot()'
      USING ERRCODE = '42501';
  END IF;

  -- Validate featured_deliverable_ids contains no NULLs and references only leadership_visible deliverables in leadership_payload
  IF array_length(NEW.featured_deliverable_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(array_agg((d->>'id')::uuid), '{}')
    INTO v_valid_ids
    FROM jsonb_array_elements(COALESCE(NEW.leadership_payload->'deliverables', '[]'::jsonb)) d;

    IF EXISTS (
      SELECT 1
      FROM unnest(NEW.featured_deliverable_ids) fid
      WHERE fid IS NULL OR NOT (fid = ANY(v_valid_ids))
    ) THEN
      RAISE EXCEPTION 'featured_deliverable_ids contains NULL or an ID not present in leadership_payload.deliverables'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'published' THEN
    IF NEW.status IS DISTINCT FROM 'published'
       OR NEW.week_key IS DISTINCT FROM OLD.week_key
       OR NEW.week_start IS DISTINCT FROM OLD.week_start
       OR NEW.week_end IS DISTINCT FROM OLD.week_end
       OR NEW.cutoff_at IS DISTINCT FROM OLD.cutoff_at
       OR NEW.leadership_payload IS DISTINCT FROM OLD.leadership_payload
       OR NEW.published_by IS DISTINCT FROM OLD.published_by
       OR NEW.published_at IS DISTINCT FROM OLD.published_at
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Published weekly snapshots only allow editing headline and featured_deliverable_ids'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_weekly_snapshots_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.weekly_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.trg_weekly_snapshots_guard();

-- 7. Snapshot Internal Notes: lock internal_payload & block DELETE once parent snapshot is published (notes remain editable)
CREATE OR REPLACE FUNCTION public.trg_snapshot_internal_notes_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_status text;
BEGIN
  SELECT status INTO v_parent_status
  FROM public.weekly_snapshots
  WHERE id = OLD.snapshot_id;

  IF TG_OP = 'DELETE' THEN
    IF v_parent_status = 'published' THEN
      RAISE EXCEPTION 'Cannot delete snapshot_internal_notes for a published weekly snapshot'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF v_parent_status = 'published' AND NEW.internal_payload IS DISTINCT FROM OLD.internal_payload THEN
    RAISE EXCEPTION 'internal_payload is immutable once its weekly snapshot is published'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_snapshot_internal_notes_immutability
  BEFORE UPDATE OR DELETE ON public.snapshot_internal_notes
  FOR EACH ROW EXECUTE FUNCTION public.trg_snapshot_internal_notes_guard();

-- 8. Profiles: block non-admin privilege escalation & prevent removing the last active admin
CREATE OR REPLACE FUNCTION public.trg_profiles_security_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_role   text;
  v_active_admins integer;
BEGIN
  -- Bypass caller-role check only when invoked by postgres / service_role (auth.uid() IS NULL)
  IF auth.uid() IS NOT NULL THEN
    v_caller_role := public.current_user_role();

    IF TG_OP = 'UPDATE' AND v_caller_role IS DISTINCT FROM 'admin' THEN
      IF NEW.role IS DISTINCT FROM OLD.role
         OR NEW.viewer_tier IS DISTINCT FROM OLD.viewer_tier
         OR NEW.email IS DISTINCT FROM OLD.email
         OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        RAISE EXCEPTION 'Only admin may modify role, viewer_tier, email, or is_active'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF (TG_OP = 'DELETE' AND OLD.role = 'admin' AND OLD.is_active)
     OR (TG_OP = 'UPDATE' AND OLD.role = 'admin' AND OLD.is_active
         AND (NEW.role <> 'admin' OR NOT NEW.is_active)) THEN
    SELECT COUNT(*) INTO v_active_admins
    FROM public.profiles
    WHERE role = 'admin' AND is_active = true AND id <> OLD.id;

    IF v_active_admins < 1 THEN
      RAISE EXCEPTION 'Cannot demote, deactivate, or delete the last active admin'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_profiles_before_write
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_profiles_security_guard();

-- 9. Comments: polymorphic referential integrity, prevent target/author tampering & protect comment bodies/flags
CREATE OR REPLACE FUNCTION public.trg_comments_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_exists      boolean;
  v_caller_role text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.target_type IS DISTINCT FROM OLD.target_type
       OR NEW.target_id IS DISTINCT FROM OLD.target_id
       OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Cannot change comment target or author after creation'
        USING ERRCODE = '42501';
    END IF;

    IF auth.uid() IS NOT NULL THEN
      v_caller_role := public.current_user_role();
      IF v_caller_role IS NULL THEN
        RAISE EXCEPTION 'Forbidden: active user account required'
          USING ERRCODE = '42501';
      -- Viewers may edit ONLY their own comment body (cannot flip is_resolved, is_followup_flag, or visibility)
      ELSIF v_caller_role = 'viewer' THEN
        IF NEW.is_resolved IS DISTINCT FROM OLD.is_resolved
           OR NEW.is_followup_flag IS DISTINCT FROM OLD.is_followup_flag
           OR NEW.visibility IS DISTINCT FROM OLD.visibility THEN
          RAISE EXCEPTION 'Viewers may only edit the body of their own comments'
            USING ERRCODE = '42501';
        END IF;
      -- Editors may toggle is_resolved on colleagues'/viewers' comments, but cannot rewrite another author's text
      ELSIF v_caller_role = 'editor' AND OLD.author_id IS DISTINCT FROM auth.uid() THEN
        IF NEW.body IS DISTINCT FROM OLD.body
           OR NEW.visibility IS DISTINCT FROM OLD.visibility
           OR NEW.is_followup_flag IS DISTINCT FROM OLD.is_followup_flag THEN
          RAISE EXCEPTION 'Editors may only resolve (not rewrite) comments authored by others'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  v_exists := CASE NEW.target_type
    WHEN 'snapshot'    THEN EXISTS (SELECT 1 FROM public.weekly_snapshots WHERE id = NEW.target_id)
    WHEN 'workstream'  THEN EXISTS (SELECT 1 FROM public.workstreams WHERE id = NEW.target_id)
    WHEN 'task'        THEN EXISTS (SELECT 1 FROM public.tasks WHERE id = NEW.target_id)
    WHEN 'issue'       THEN EXISTS (SELECT 1 FROM public.issues WHERE id = NEW.target_id)
    WHEN 'deliverable' THEN EXISTS (SELECT 1 FROM public.deliverables WHERE id = NEW.target_id)
    ELSE false
  END;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'Referenced comment target (% / %) does not exist', NEW.target_type, NEW.target_id
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_comments_before_write
  BEFORE INSERT OR UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.trg_comments_guard();
