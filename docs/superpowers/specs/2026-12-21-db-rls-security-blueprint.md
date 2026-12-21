# Cadence — PostgreSQL Schema, RLS, RPC & Security Blueprint

- **Companion To**: [2026-12-21-weekly-work-tracker-design.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-weekly-work-tracker-design.md)
- **Date**: 2026-12-21
- **Owner**: `spec-architect` (Backend, PostgreSQL, Supabase RLS & Security)
- **Target Stack**: PostgreSQL 15+ (Supabase Free Tier), Next.js App Router (Vercel Hobby), $0/mo
- **Status**: Final Architecture Blueprint — Decisions Locked (Ready for QA Audit & Pre-Build Sign-Off)

---

## 1. Architectural Invariants & Settled Builder-Check Refinements

All DDL, triggers, RLS policies, and RPCs in this document strictly enforce these invariants:

1. **Backlog vs. Active Weekly Scope**: `tasks.status` is `'backlog' | 'todo' | 'in_progress' | 'blocked' | 'done'`. Items in `'backlog'` represent future roadmap scope and **never** appear in weekly active/carry-over diffs and **never** increment `carry_over_count`.
2. **Delta-Based Weekly Capture (Zero Dropped Items)**: Mid-week publishes (e.g., Thursday meeting inside Mon–Sun ISO week) never drop items finished on Friday–Sunday. `tasks`, `issues`, and `deliverables` carry `captured_in_snapshot_id`. Items completed/resolved/created with `captured_in_snapshot_id IS NULL` and timestamp `<= cutoff_at` are captured in the next published snapshot and atomically stamped, while items completed *after* Thursday's publish remain `NULL` and are captured in the following week.
3. **Carry-Over Scope & Idempotency**: `carry_over_count` increments **only** on `tasks.status IN ('todo', 'in_progress', 'blocked')` and `issues.status IN ('open', 'in_progress')` across workstreams with `status IN ('active', 'maintenance')` (excluding `'archived'`, `'backlog'`, `'done'`, `'resolved'`), guarded by `last_carried_week_key IS DISTINCT FROM snapshot.week_key`.
4. **Full Historical Replay (Executive + Operational + Print PDF)**: `weekly_snapshots.leadership_payload` (JSONB) freezes complete `leadership_visible` operational detail — workstreams, milestones, completed & active/carry-over tasks, open & resolved issues, full routine runs with step states, active cycle definitions & entities with **both `display_name` and `alias_code`**, and all week deliverables with `is_featured`.
5. **Airtight Internal Isolation**: `snapshot_internal_notes` is a separate table with **zero** RLS policies for `viewer`. It stores both editable `notes` text and frozen `internal_payload` JSONB (containing exclusively `team_internal` history). `weekly_snapshots.leadership_payload` contains zero `team_internal` data.
6. **Post-Publish Immutability with Safe Editorial Amendments**: Once `weekly_snapshots.status = 'published'`, a database trigger locks `status`, `week_key`, `week_start`, `week_end`, `cutoff_at`, `leadership_payload`, `published_by`, `published_at`, and `snapshot_internal_notes.internal_payload`. Only editorial fields (`weekly_snapshots.headline`, `weekly_snapshots.featured_deliverable_ids`, `snapshot_internal_notes.notes`) and appending `action_items`/`comments` are permitted.
7. **Zero Financial / Baht Columns**: No table or JSONB payload anywhere in the database stores monetary amounts, PO values, rebate figures, or currency fields. Partnership tracks stages + non-financial `reconciliation_status` (`not_checked | matched | mismatch`) + qualitative `variance_note`.
8. **Locked User Decisions (Zero Ambiguity)**:
   - **Auth & Invite — Option A (Locked)**: Email + Password (+ optional TOTP 2FA) **ONLY**. Zero custom SMTP, zero Magic Link / Email OTP. Admin generates one-time anti-prefetch invite/recovery links in `/settings` and copies them via Teams/LINE (strictly 2 free cloud accounts: Vercel + Supabase). *Option B (Custom SMTP + 6-digit Email OTP) is removed/rejected.*
   - **Viewer Mid-Week Default Landing — Option A (Locked)**: When a `viewer` (Manager / Head of Procurement) opens `/weekly`, default to the **Latest Published Snapshot** (`workspace_settings.viewer_default_landing = 'latest_published'`) with a 1-click tab/toggle to `Live สัปดาห์ปัจจุบัน` (strictly `leadership_visible` items; falls back to `Live` only when zero published snapshots exist yet). *Option B (`live` default for viewers) is removed/rejected.*

---

## 2. Complete PostgreSQL DDL Blueprint

> **Conventions**:
> - Timezone for ISO week boundary calculations: `'Asia/Bangkok'` (UTC+7). All timestamps stored as `timestamptz` (UTC).
> - ISO week format regex: `^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$` (e.g., `2026-W51`).
> - External URLs restricted to `^https?://` to block `javascript:` / `data:` URI XSS.
> - Shared `updated_at` trigger function applied to all mutable tables.

### 2.1 Extensions & Utility Trigger Functions

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at maintenance trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
```

### 2.2 Core Tables (15 Tables)

#### 1. `public.profiles`
```sql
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
```

#### 2. `public.workspace_settings` (Singleton Row)
```sql
CREATE TABLE public.workspace_settings (
  id                     smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  workspace_name         text NOT NULL DEFAULT 'Cadence'
                           CHECK (length(trim(workspace_name)) > 0),
  weekly_meeting_day     smallint NOT NULL DEFAULT 5
                           CHECK (weekly_meeting_day BETWEEN 0 AND 6), -- 0=Sun, 1=Mon ... 5=Fri, 6=Sat
  default_mask_aliases   boolean NOT NULL DEFAULT true,
  viewer_default_landing text NOT NULL DEFAULT 'latest_published'
                           CHECK (viewer_default_landing = 'latest_published'), -- Locked User Decision (Option A): Viewer lands on latest published snapshot + 1-click Live tab (Option B removed)
  updated_by             uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_workspace_settings_updated_at
  BEFORE UPDATE ON public.workspace_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

#### 3. `public.workstreams`
```sql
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
```

#### 4. `public.weekly_snapshots`
*(Declared before `tasks`, `issues`, `deliverables`, `action_items` so they can FK to `weekly_snapshots.id`.)*
```sql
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
```

#### 5. `public.snapshot_internal_notes` (RLS-Locked to `admin`/`editor` Only)
```sql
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
```

#### 6. `public.milestones`
```sql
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
```

#### 7. `public.tasks`
```sql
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
```

#### 8. `public.issues`
```sql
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
```

#### 9. `public.deliverables`
```sql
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
```

#### 10. `public.routine_templates`
```sql
CREATE TABLE public.routine_templates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (length(trim(name)) > 0),
  -- Array of: {"id": "proc_step_1", "order": 1, "title": "ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์", "is_required": true}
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
```

#### 11. `public.routine_runs`
```sql
CREATE TABLE public.routine_runs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id   uuid NOT NULL REFERENCES public.routine_templates(id) ON DELETE CASCADE,
  workstream_id uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  week_key      text NOT NULL
                  CHECK (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  status        text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'completed', 'completed_with_issues', 'skipped')),
  -- Self-contained step snapshot copied from template on run creation so editing templates never breaks history:
  -- [{"step_id": "proc_step_1", "order": 1, "title": "...", "is_required": true, "checked": true, "checked_at": "2026-12-16T04:00:00Z", "checked_by": "uuid"}]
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
```

#### 12. `public.cycle_definitions`
```sql
CREATE TABLE public.cycle_definitions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workstream_id uuid NOT NULL REFERENCES public.workstreams(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (length(trim(name)) > 0), -- e.g. 'Q4 2026'
  -- Ordered array: [{"id": "stage_1", "order": 1, "label": "รอไฟล์ Excel", "short_label": "รอไฟล์", "counts_as_ready_for_head": false, "is_terminal": false}, ...]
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
```

#### 13. `public.cycle_entities` (ZERO Financial / Baht Columns)
```sql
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
```

#### 14. `public.comments`
*(Declared before `action_items` so `action_items.source_comment_id` can reference `comments.id` for Follow-up Flag resolution sync.)*
```sql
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
```

#### 15. `public.action_items`
```sql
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
```

### 2.3 Integrity, State-Maintenance & Immutability Triggers

```sql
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
      -- Re-opened task can be captured again upon future completion without touching past frozen snapshots
      NEW.captured_in_snapshot_id := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tasks_before_write
  BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_tasks_lifecycle();

-- 2. Milestones: auto-recompute progress_percent from linked tasks when manual_progress = false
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

-- 3. Issues & Action Items: auto-maintain resolved_at (and clear issues.captured_in_snapshot_id on reopen)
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

-- Sync linked follow-up comment resolution when action_item transitions to/from 'done'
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

-- 4b. Cycle Definitions: block removing a stage while any cycle_entities row references it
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

-- 4. Routine Runs: auto-maintain completed_at & verify template belongs to workstream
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

-- 6. Weekly Snapshots: enforce atomic publish path, post-publish immutability & featured_deliverable_ids subset validation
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

-- 8. Profiles: prevent non-admins from escalating role/viewer_tier/email/is_active; prevent removing last active admin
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
  -- Bypass guard only when invoked by postgres / service_role (auth.uid() IS NULL)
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

-- 9. Comments: polymorphic referential integrity, prevent target/author tampering & protect other users' comment bodies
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
      -- Viewers may edit ONLY their own comment body (cannot flip is_resolved or is_followup_flag)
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
```

---

## 3. Snapshot JSONB Contracts (`leadership_payload` & `internal_payload`)

### 3.1 `weekly_snapshots.leadership_payload` (`leadership_visible` ONLY)

Freezes full operational + executive detail so `/weekly/[weekKey]` (Executive View, Operational View, Meeting Mode) and `/weekly/[weekKey]/print` replay identically forever without querying live mutable tables.

> **Featured Deliverables Source of Truth**: On any `draft` or `published` snapshot (UI, Meeting Mode, and Print PDF), **`weekly_snapshots.featured_deliverable_ids`** is the authoritative rendering source of truth for which deliverables are featured — overriding the point-in-time frozen `leadership_payload.deliverables[i].is_featured` flag after post-publish editorial edits. Live mode reads `public.deliverables.is_featured` directly.

```json
{
  "schema_version": 1,
  "week_key": "2026-W51",
  "week_start": "2026-12-14",
  "week_end": "2026-12-20",
  "captured_at": "2026-12-17T08:00:00Z",
  "cutoff_at": "2026-12-17T08:00:00Z",
  "summary_metrics": {
    "workstreams_total": 4,
    "on_track_count": 3,
    "at_risk_count": 1,
    "blocked_count": 0,
    "completed_tasks_count": 5,
    "active_tasks_count": 6,
    "carry_over_tasks_count": 2,
    "open_issues_count": 2,
    "resolved_issues_count": 1,
    "routine_anomaly_count": 0,
    "deliverables_count": 3
  },
  "workstreams": [
    {
      "id": "uuid",
      "slug": "partnership-dashboard",
      "name": "Partnership Dashboard",
      "status": "active",
      "health": "at_risk",
      "current_phase": "Q4 2026 Rebate Cycle",
      "progress_percent": 70,
      "owner_id": "uuid",
      "owner_name": "Peerapon N.",
      "enabled_modules": {
        "milestones": true,
        "issues": true,
        "weekly_routine": false,
        "cycle_matrix": true
      },
      "primary_link": "https://app.powerbi.com/...",
      "sort_order": 2,
      "milestones": [
        {
          "id": "uuid",
          "title": "ปิดรอบตรวจ Q4 2026 ครบทุก Distributor",
          "target_date": "2026-12-25",
          "progress_percent": 65,
          "manual_progress": false,
          "status": "in_progress",
          "sort_order": 1
        }
      ],
      "completed_tasks": [
        {
          "id": "uuid",
          "milestone_id": "uuid",
          "title": "อัปเดตเงื่อนไข Distributor กลุ่ม A",
          "description": "...",
          "owner_id": "uuid",
          "owner_name": "BA Name",
          "due_date": "2026-12-16",
          "completed_at": "2026-12-16T09:15:00Z",
          "carry_over_count": 0
        }
      ],
      "active_tasks": [
        {
          "id": "uuid",
          "milestone_id": "uuid",
          "title": "ตรวจเงื่อนไข DIST-04",
          "description": "...",
          "status": "in_progress",
          "owner_id": "uuid",
          "owner_name": "BA Name",
          "due_date": "2026-12-18",
          "carry_over_count": 1
        }
      ],
      "open_issues": [
        {
          "id": "uuid",
          "title": "รอข้อมูล PO ปลายเดือนจาก Distributor",
          "description": "...",
          "category": "dependency",
          "severity": "high",
          "waiting_on": "Distributor",
          "status": "open",
          "owner_id": "uuid",
          "owner_name": "Peerapon N.",
          "opened_at": "2026-12-11T03:00:00Z",
          "age_days": 6,
          "carry_over_count": 1
        }
      ],
      "resolved_issues": [
        {
          "id": "uuid",
          "title": "สูตร Group Brand ซ้ำในหน้า Summary",
          "category": "bug",
          "severity": "medium",
          "waiting_on": "Internal",
          "opened_at": "2026-12-12T04:00:00Z",
          "resolved_at": "2026-12-15T10:30:00Z",
          "resolution_note": "แก้ DAX measure และเทียบผลแล้ว",
          "carry_over_count": 0
        }
      ],
      "routine_runs": [
        {
          "id": "uuid",
          "template_id": "uuid",
          "template_name": "คลีนชื่อ Vendor ภาษาไทยก่อน Scheduled Refresh",
          "week_key": "2026-W51",
          "status": "completed",
          "step_states": [
            {
              "step_id": "proc_step_1",
              "order": 1,
              "title": "ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์",
              "is_required": true,
              "checked": true,
              "checked_at": "2026-12-16T04:00:00Z",
              "checked_by": "uuid"
            }
          ],
          "history_12w": [
            { "week_key": "2026-W48", "status": null },
            { "week_key": "2026-W49", "status": "completed_with_issues" },
            { "week_key": "2026-W50", "status": "completed" },
            { "week_key": "2026-W51", "status": "completed" }
          ],
          "notes": "พบ Vendor เปลี่ยนชื่อภาษาไทย 3 ราย แก้ Dim Mapping แล้ว",
          "performed_by": "uuid",
          "performed_by_name": "BA Name",
          "completed_at": "2026-12-16T06:00:00Z"
        }
      ],
      "cycles": [
        {
          "cycle_id": "uuid",
          "name": "Q4 2026",
          "stages": [
            {
              "id": "stage_1",
              "order": 1,
              "label": "รอไฟล์ Excel",
              "short_label": "รอไฟล์",
              "counts_as_ready_for_head": false,
              "is_terminal": false
            }
          ],
          "summary": {
            "total": 10,
            "matched": 7,
            "mismatch": 1,
            "not_checked": 2,
            "ready_for_head": 5,
            "ready_for_meeting": 2,
            "stage_counts": [
              { "stage_id": "stage_6", "label": "ส่ง Head of Procurement", "count": 3 }
            ]
          },
          "entities": [
            {
              "id": "uuid",
              "display_name": "Distributor Alpha",
              "alias_code": "DIST-01",
              "current_stage_id": "stage_6",
              "current_stage_label": "ส่ง Head of Procurement",
              "reconciliation_status": "matched",
              "last_checked_at": "2026-12-16T08:00:00Z",
              "checked_by": "uuid",
              "checked_by_name": "BA Name",
              "variance_note": "ตรวจสอบรายการครบถ้วนตรงกัน",
              "owner_id": "uuid",
              "owner_name": "BA Name",
              "due_date": "2026-12-20",
              "external_link": null,
              "sort_order": 1
            }
          ]
        }
      ]
    }
  ],
  "deliverables": [
    {
      "id": "uuid",
      "workstream_id": "uuid",
      "workstream_name": "Procurement Dashboard",
      "title": "Vendor Dim Star Schema",
      "caption": "โครงสร้างตาราง Dim หลังแยก Vendor ภาษาไทย",
      "deliverable_type": "screenshot",
      "image_path": "<workstream_uuid>/<file_uuid>.webp",
      "before_image_path": null,
      "external_url": null,
      "week_key": "2026-W51",
      "is_featured": true,
      "created_by": "uuid",
      "created_by_name": "Peerapon N.",
      "created_at": "2026-12-16T07:20:00Z"
    }
  ]
}
```

### 3.2 `snapshot_internal_notes.internal_payload` (`team_internal` ONLY)

Mirrors the same `workstreams[]` (`milestones`, `completed_tasks`, `active_tasks`, `open_issues`, `resolved_issues`, `routine_runs`, `cycle_entities`) and `deliverables[]` schema, filtered strictly by `visibility = 'team_internal'`. Stored exclusively inside `snapshot_internal_notes` (zero `viewer` access at RLS) and **never** fetched or rendered when Meeting Mode is active.

---

## 4. Row-Level Security (RLS) Policy Matrix & Storage Authorization

### 4.1 Security Helper Functions

All RLS policies call `(SELECT public.current_user_role())` (scalar subselect enables PostgreSQL initPlan caching once per statement).

```sql
-- Active user role lookup; deactivated users immediately resolve to NULL (revoking all DB access even with live JWT)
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

-- Non-sensitive team roster RPC for display names/roles (omits email so viewers cannot enumerate colleague emails)
CREATE OR REPLACE FUNCTION public.get_team_roster()
RETURNS TABLE (
  id          uuid,
  full_name   text,
  role        text,
  viewer_tier text,
  is_active   boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, p.full_name, p.role, p.viewer_tier, p.is_active
  FROM public.profiles p
  WHERE public.current_user_role() IS NOT NULL
  ORDER BY p.full_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_team_roster() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_team_roster() TO authenticated;

-- Builder Implementation Note: Because `profiles` RLS restricts `viewer` to `id = auth.uid()` (protecting colleague emails),
-- all Live views accessible to `viewer` (`/weekly` Live, `/workstreams/[slug]`, `/deliverables`, `/blockers`) MUST resolve
-- colleague display names (`owner_id`, `author_id`, `checked_by`, `performed_by`, `created_by`) via `supabase.rpc('get_team_roster')`
-- rather than direct PostgREST `profiles(...)` foreign-key joins. (Historical snapshots already embed `*_name` in `leadership_payload`.)

-- Storage deletion guard: returns true if an object path is referenced by any captured deliverable or published snapshot (fail-closed true for non-team roles)
CREATE OR REPLACE FUNCTION public.is_deliverable_object_captured(p_object_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN COALESCE(public.current_user_role(), '') IN ('admin', 'editor') THEN (
      EXISTS (
        SELECT 1 FROM public.deliverables d
        WHERE d.captured_in_snapshot_id IS NOT NULL
          AND (d.image_path = p_object_path OR d.before_image_path = p_object_path)
      )
      OR EXISTS (
        SELECT 1 FROM public.weekly_snapshots ws
        WHERE ws.status = 'published'
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(ws.leadership_payload->'deliverables', '[]'::jsonb)) d
            WHERE d->>'image_path' = p_object_path OR d->>'before_image_path' = p_object_path
          )
      )
      OR EXISTS (
        SELECT 1 FROM public.weekly_snapshots ws
        JOIN public.snapshot_internal_notes sin ON sin.snapshot_id = ws.id
        WHERE ws.status = 'published'
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(sin.internal_payload->'deliverables', '[]'::jsonb)) d
            WHERE d->>'image_path' = p_object_path OR d->>'before_image_path' = p_object_path
          )
      )
    )
    ELSE true
  END;
$$;

REVOKE ALL ON FUNCTION public.is_deliverable_object_captured(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_deliverable_object_captured(text) TO authenticated;

-- Polymorphic target visibility check for comments RLS
CREATE OR REPLACE FUNCTION public.can_viewer_access_target(p_target_type text, p_target_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE p_target_type
    WHEN 'snapshot'    THEN EXISTS (SELECT 1 FROM public.weekly_snapshots WHERE id = p_target_id AND status = 'published')
    WHEN 'workstream'  THEN EXISTS (SELECT 1 FROM public.workstreams WHERE id = p_target_id)
    WHEN 'task'        THEN EXISTS (SELECT 1 FROM public.tasks WHERE id = p_target_id AND visibility = 'leadership_visible')
    WHEN 'issue'       THEN EXISTS (SELECT 1 FROM public.issues WHERE id = p_target_id AND visibility = 'leadership_visible')
    WHEN 'deliverable' THEN EXISTS (SELECT 1 FROM public.deliverables WHERE id = p_target_id AND visibility = 'leadership_visible')
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.can_viewer_access_target(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_viewer_access_target(text, uuid) TO authenticated;
```

### 4.2 Complete 15-Table RLS Policy Matrix

> **Default Deny**: `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` (and `FORCE ROW LEVEL SECURITY` where appropriate) on all 15 tables. Role `anon` has **zero** policies and **zero** access to all tables, RPCs, and storage objects.

| # | Table | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
|---|---|---|---|---|---|
| 1 | `profiles` | `admin`/`editor`: all rows.<br>`viewer`: `id = auth.uid()` only *(colleague display names via `get_team_roster()`)*. | `admin` only *(or `service_role` during invite)*. | `admin`: all rows.<br>`editor`/`viewer`: `id = auth.uid()` only *(trigger blocks changing `role`, `viewer_tier`, `email`, `is_active`)*. | `admin` only *(trigger blocks deleting last active admin)*. |
| 2 | `workspace_settings` | `admin`, `editor`, `viewer`. | Denied *(seeded singleton `id = 1`)*. | `admin` only. | Denied. |
| 3 | `workstreams` | `admin`, `editor`, `viewer`. | `admin`: any.<br>`editor`: `status <> 'archived'`.<br>`viewer`: denied. | `admin`: any.<br>`editor`: `USING (status <> 'archived') WITH CHECK (status <> 'archived')`.<br>`viewer`: denied. | `admin` only. |
| 4 | `milestones` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible'`. | `admin`, `editor`. | `admin`, `editor`. | `admin`, `editor`. |
| 5 | `tasks` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible'`. | `admin`, `editor`. | `admin`, `editor`. | `admin`, `editor`. |
| 6 | `issues` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible'`. | `admin`, `editor`. | `admin`, `editor`. | `admin`, `editor`. |
| 7 | `deliverables` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible'`. | `admin`/`editor` (`created_by = auth.uid()`). | `admin`, `editor`. | `admin`: any *(incl. emergency unredacted purge)*.<br>`editor`: `captured_in_snapshot_id IS NULL`. |
| 8 | `routine_templates` | `admin`, `editor`, `viewer`. | `admin`, `editor`. | `admin`, `editor`. | `admin` only *(editors deactivate via `is_active = false`)*. |
| 9 | `routine_runs` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible'`. | `admin`, `editor`. | `admin`, `editor`. | `admin`, `editor`. |
| 10 | `cycle_definitions` | `admin`, `editor`, `viewer`. | `admin`, `editor`. | `admin`, `editor`. | `admin` only. |
| 11 | `cycle_entities` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible'`. | `admin`, `editor`. | `admin`, `editor`. | `admin`, `editor`. |
| 12 | `weekly_snapshots` | `admin`/`editor`: all (`draft` & `published`).<br>`viewer`: `status = 'published'` only. | `admin`/`editor` (`status = 'draft'`; via `prepare_weekly_draft`). | `admin`/`editor` *(immutability trigger locks frozen fields once `published`, permitting only `headline` & `featured_deliverable_ids`)*. | `admin`/`editor` ONLY when `status = 'draft'` *(trigger also blocks deleting `published`)*. |
| 13 | `snapshot_internal_notes` | `admin`, `editor` only.<br>**`viewer`: ZERO ACCESS (denied).** | `admin`, `editor` ONLY when parent snapshot `status = 'draft'`.<br>**`viewer`: denied.** | `admin`, `editor` only *(trigger locks `internal_payload` once published; only `notes` editable)*.<br>**`viewer`: denied.** | `admin`, `editor` ONLY when parent snapshot `status = 'draft'` *(trigger also blocks `DELETE` when parent `published`)*.<br>**`viewer`: denied.** |
| 14 | `action_items` | `admin`/`editor`: all.<br>`viewer`: `snapshot_id IS NULL OR EXISTS (published snapshot)`. | `admin`/`editor`: `created_by = auth.uid()` *(trigger requires `source_comment_id` to be `leadership_visible`)*.<br>`viewer`: `created_by = auth.uid() AND status = 'open' AND (snapshot_id IS NULL OR published snapshot) AND (source_comment_id IS NULL OR own leadership_visible comment)`. | `admin`, `editor` only. | `admin`, `editor` only. |
| 15 | `comments` | `admin`/`editor`: all.<br>`viewer`: `visibility = 'leadership_visible' AND can_viewer_access_target(target_type, target_id)`. | `admin`/`editor`: `author_id = auth.uid()` *(CHECK forbids `is_followup_flag = true` on `team_internal`)*.<br>`viewer`: `author_id = auth.uid() AND visibility = 'leadership_visible' AND can_viewer_access_target(target_type, target_id)`. | `admin`: all.<br>`editor`: own rows freely; other authors' rows `is_resolved` only *(enforced by trigger)*.<br>`viewer`: own row (`author_id = auth.uid()`) editing `body` ONLY *(trigger blocks changing `target_*`, `author_id`, `visibility`, `is_resolved`, `is_followup_flag`)*. | `admin`: any.<br>`editor`: `author_id = auth.uid()`.<br>`viewer`: `author_id = auth.uid() AND visibility = 'leadership_visible'`. |

### 4.3 Reference RLS Policy SQL Pattern

```sql
-- Enable RLS across all 15 tables
ALTER TABLE public.profiles                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_settings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workstreams              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_snapshots         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snapshot_internal_notes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliverables             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_templates        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_runs             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cycle_definitions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cycle_entities           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_items             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments                 ENABLE ROW LEVEL SECURITY;

-- Example critical policies (applied consistently to all 15 tables per Section 4.2):

-- workstreams: editor cannot archive or unarchive
CREATE POLICY workstreams_select_all ON public.workstreams
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IS NOT NULL);

CREATE POLICY workstreams_write_admin ON public.workstreams
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin')
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');

CREATE POLICY workstreams_insert_editor ON public.workstreams
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) = 'editor' AND status <> 'archived');

CREATE POLICY workstreams_update_editor ON public.workstreams
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) = 'editor' AND status <> 'archived')
  WITH CHECK ((SELECT public.current_user_role()) = 'editor' AND status <> 'archived');

-- visibility-scoped operational tables (pattern for milestones, tasks, issues, routine_runs, cycle_entities)
CREATE POLICY tasks_select_policy ON public.tasks
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY tasks_write_team ON public.tasks
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- weekly_snapshots: viewer sees published ONLY
CREATE POLICY snapshots_select_policy ON public.weekly_snapshots
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND status = 'published')
  );

CREATE POLICY snapshots_insert_team ON public.weekly_snapshots
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor') AND status = 'draft');

CREATE POLICY snapshots_update_team ON public.weekly_snapshots
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY snapshots_delete_draft_team ON public.weekly_snapshots
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor') AND status = 'draft');

-- snapshot_internal_notes: ZERO viewer policies (default deny); INSERT & DELETE restricted to parent draft only
CREATE POLICY snapshot_internal_notes_select_team ON public.snapshot_internal_notes
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY snapshot_internal_notes_insert_draft_team ON public.snapshot_internal_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND EXISTS (SELECT 1 FROM public.weekly_snapshots ws WHERE ws.id = snapshot_id AND ws.status = 'draft')
  );

CREATE POLICY snapshot_internal_notes_update_team ON public.snapshot_internal_notes
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY snapshot_internal_notes_delete_draft_team ON public.snapshot_internal_notes
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND EXISTS (SELECT 1 FROM public.weekly_snapshots ws WHERE ws.id = snapshot_id AND ws.status = 'draft')
  );

-- action_items: viewer can read non-draft-attached items & raise open items on published snapshots
CREATE POLICY action_items_select_policy ON public.action_items
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR (
      (SELECT public.current_user_role()) = 'viewer'
      AND (
        snapshot_id IS NULL
        OR EXISTS (SELECT 1 FROM public.weekly_snapshots ws WHERE ws.id = snapshot_id AND ws.status = 'published')
      )
    )
  );

CREATE POLICY action_items_insert_viewer ON public.action_items
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = 'viewer'
    AND created_by = (SELECT auth.uid())
    AND status = 'open'
    AND (
      snapshot_id IS NULL
      OR EXISTS (SELECT 1 FROM public.weekly_snapshots ws WHERE ws.id = snapshot_id AND ws.status = 'published')
    )
    AND (
      source_comment_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.comments c
        WHERE c.id = source_comment_id
          AND c.author_id = (SELECT auth.uid())
          AND c.visibility = 'leadership_visible'
      )
    )
  );

-- comments: polymorphic target access verified for viewer
CREATE POLICY comments_select_policy ON public.comments
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR (
      (SELECT public.current_user_role()) = 'viewer'
      AND visibility = 'leadership_visible'
      AND public.can_viewer_access_target(target_type, target_id)
    )
  );

CREATE POLICY comments_insert_viewer ON public.comments
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
    AND public.can_viewer_access_target(target_type, target_id)
  );

CREATE POLICY comments_update_viewer ON public.comments
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
    AND public.can_viewer_access_target(target_type, target_id)
  )
  WITH CHECK (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
    AND public.can_viewer_access_target(target_type, target_id)
  );

CREATE POLICY comments_delete_viewer ON public.comments
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
  );
```

### 4.4 Private Storage Bucket (`deliverables`) & 15-Minute Signed URL Flow

#### Bucket Configuration
```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'deliverables',
  'deliverables',
  false,
  5242880,                           -- 5 MB max (redacted WebP averages ~150-300 KB)
  ARRAY['image/webp', 'image/png']   -- SVG explicitly forbidden (XSS risk)
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/webp', 'image/png'];
```

#### `storage.objects` RLS Policies
- **Object Path Grammar**: `{workstream_id}/{uuid}.webp` (or `.png` fallback). Client-side HTML5 Canvas redaction/blur **always** executes before bytes are uploaded.
- **`INSERT`**: `admin` and `editor` ONLY; enforces `bucket_id = 'deliverables'`, 2-segment UUID path matching an existing non-archived `workstreams.id`.
- **`UPDATE`**: **Denied** for all roles (objects are immutable; replacing an image uploads a new UUID).
- **`DELETE`**: Split by role at the Storage RLS layer:
  - `admin`: may delete any object in `deliverables` *(enables immediate Emergency Unredacted Upload Purge)*.
  - `editor`: may delete **only** objects where `NOT public.is_deliverable_object_captured(name)` (cannot delete any object referenced by a captured deliverable or any published snapshot's `leadership_payload`/`internal_payload`).
- **`SELECT`**: **`admin` and `editor` ONLY — ZERO direct Storage `SELECT` for `viewer`!** This blocks a `viewer` from calling `supabase.storage` directly with a guessed `team_internal` path.

```sql
CREATE POLICY storage_deliverables_insert_team ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$'
    AND EXISTS (
      SELECT 1 FROM public.workstreams w
      WHERE w.id::text = (storage.foldername(name))[1]
        AND w.status <> 'archived'
    )
  );

CREATE POLICY storage_deliverables_select_team ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) IN ('admin', 'editor')
  );

CREATE POLICY storage_deliverables_delete_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) = 'admin'
  );

CREATE POLICY storage_deliverables_delete_editor ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) = 'editor'
    AND NOT public.is_deliverable_object_captured(name)
  );
```

#### Server-Side 15-Minute Signed URL Authorization Flow

All image URLs (Live Deliverables Gallery, Historical Snapshot Replay, Meeting Mode, Print PDF) are generated exclusively on the server (Next.js Server Components or `POST /api/deliverables/signed-urls`) via a strict 2-step flow:

1. **RLS-Scoped Authorization Check** (using the caller's SSR Supabase client — **never** `service_role`):
   - **Live Deliverable (`source = 'deliverable'`)**: Query `public.deliverables` by `id` using the caller's JWT. If RLS returns no row, or requested `path` matches neither `image_path` nor `before_image_path`, return `403`/`404`.
   - **Historical Snapshot (`source = 'snapshot'`)**: Query `public.weekly_snapshots` by `snapshot_id` using the caller's JWT (RLS restricts `viewer` to `status = 'published'`). Verify `path` exists inside `leadership_payload->'deliverables'` (`image_path` or `before_image_path`). Only when caller is `admin`/`editor` **and** `meetingMode = false` may the server additionally check `snapshot_internal_notes.internal_payload->'deliverables'`.
2. **Short-Lived Signing** (using server-only `supabaseAdmin` `service_role`):
   - Call `supabaseAdmin.storage.from('deliverables').createSignedUrl(path, 900)` (**900s = 15-minute TTL**).
   - Return `{ path, signedUrl, expiresAt }` with response header `Cache-Control: private, no-store`.
   - Never persist signed URLs in Postgres or localStorage; regenerate on page render / before expiry.
3. **Emergency Unredacted Upload Purge (`admin` only)**: If unredacted data is accidentally uploaded, `admin` deletes the object from Storage immediately (all active signed URLs return `404` within 0s) and removes/replaces the `deliverables` record.

---

## 5. Atomic SQL RPC Specifications

All three RPCs are `SECURITY DEFINER`, pin `SET search_path = public, pg_temp`, revoke `PUBLIC` execute, grant `EXECUTE` to `authenticated`, and enforce `(SELECT public.current_user_role()) IN ('admin', 'editor')` as their first statement.

### 5.1 Shared Internal Payload Builder Helper (`public._build_snapshot_payloads`)

Internal helper (`REVOKE ALL` from `PUBLIC` and `authenticated` — callable only by `prepare_weekly_draft` and `publish_weekly_snapshot`) that deterministically builds **both** `leadership_payload` (`visibility = 'leadership_visible'`) and `internal_payload` (`visibility = 'team_internal'`) as of `p_cutoff_at`:

```sql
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
              -- If an internal-only run already exists for (rt, p_week_key), do not emit a virtual leadership stub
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

  -- Deliverables captured in this window (or explicitly tagged to p_week_key while still uncaptured)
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
```

### 5.2 RPC (a): `public.prepare_weekly_draft(p_week_key text DEFAULT NULL)`

- **Purpose**: Create or idempotently refresh a `draft` snapshot for the current OR a previous unpublished ISO week without mutating any live tasks, issues, or deliverables.
- **Returns**: `jsonb` — `{ "snapshot_id": uuid, "week_key": text, "week_start": date, "week_end": date, "cutoff_at": timestamptz, "is_new": boolean, "summary_metrics": jsonb }`.

```sql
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
```

### 5.3 RPC (b): `public.publish_weekly_snapshot(p_snapshot_id uuid)`

- **Purpose**: Atomically finalize and freeze a `draft` snapshot (`leadership_payload` + `internal_payload`), stamp delta capture (`captured_in_snapshot_id`) on finished items, and increment `carry_over_count` idempotently on active incomplete work.
- **Exact Transaction Order (Critical)**:
  1. Verify `admin`/`editor`, acquire global publish advisory lock + `FOR UPDATE` lock on snapshot row, reject if missing or already `'published'`.
  2. Recompute `v_cutoff_at` and rebuild fresh `leadership_payload` & `internal_payload` so edits made during draft review are captured cleanly (preserving `carry_over_count` values *entering* this week inside the frozen snapshot).
  3. Freeze `snapshot_internal_notes.internal_payload` **BEFORE** flipping `weekly_snapshots.status` to `'published'` (respecting the immutability trigger).
  4. Flip `weekly_snapshots.status = 'published'`, freeze `leadership_payload`, set `published_by = auth.uid()`, `published_at = now()`.
  5. Stamp `captured_in_snapshot_id = p_snapshot_id` on uncaptured `done` tasks, `resolved` issues, and `deliverables` (`<= v_cutoff_at`, non-archived workstreams).
  6. Increment `carry_over_count = carry_over_count + 1` and stamp `last_carried_week_key = v_week_key` ONLY on `tasks.status IN ('todo', 'in_progress', 'blocked')` and `issues.status IN ('open', 'in_progress')` across `workstreams.status IN ('active', 'maintenance')` where `created_at/opened_at <= v_cutoff_at` and `last_carried_week_key IS DISTINCT FROM v_week_key`.
- **Returns**: `jsonb` with exact audit counts.

```sql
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

  -- 1. Rebuild fresh payloads at exact publish cutoff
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
```

### 5.4 RPC (c): `public.clone_cycle(p_source_cycle_id uuid, p_new_name text, p_deactivate_source boolean DEFAULT true)`

- **Purpose**: 1-click "Start Next Quarter" — clones a cycle's stage definitions and entity roster (preserving `display_name`, `alias_code`, `owner_id`, `visibility`, `sort_order`), resetting every entity to Stage 1, `reconciliation_status = 'not_checked'`, `variance_note = NULL`, `external_link = NULL` (avoiding stale prior-quarter workbook URLs), and `NULL` audit timestamps/due dates; marks source cycle `is_active = false` by default (remains readable in history selector).
- **Returns**: `jsonb` — `{ "new_cycle_id": uuid, "workstream_id": uuid, "name": text, "initial_stage_id": text, "cloned_entity_count": int }`.

```sql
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
```

### 5.5 Routine Run Auto-Initialization Pattern (`public.ensure_weekly_routine_run`)

To support Weekly Routine Log creation without duplicating runs, mutating past template steps, or allowing `viewer` writes:
- `public.ensure_weekly_routine_run(p_template_id uuid, p_week_key text DEFAULT NULL)` runs as **`SECURITY INVOKER`** (subject to RLS), explicitly asserts `COALESCE(public.current_user_role(), '') IN ('admin', 'editor')` (raising `42501` for `viewer` or deactivated users), and rejects inactive templates (`is_active = false`, `22023`).
- Executes an idempotent `INSERT INTO public.routine_runs (...) SELECT ... FROM public.routine_templates ... ON CONFLICT (template_id, week_key) DO NOTHING`, projecting each template step into `step_states` as `{"step_id": s->>'id', "order": (s->>'order')::int, "title": s->>'title', "is_required": COALESCE((s->>'is_required')::boolean, true), "checked": false, "checked_at": null, "checked_by": null}`.
- `viewer` page loads NEVER invoke `ensure_weekly_routine_run`; when no run exists yet, the UI displays a read-only `pending` placeholder derived from the active template.

---

## 6. Authentication, Invite & Session Architecture (Option A — Locked)

> **Locked User Decision**: **Option A ONLY** — Email + Password (+ optional TOTP 2FA) with zero-SMTP Admin link-copy invites/resets. Stays strictly on **2 free cloud accounts** (Vercel + Supabase).
>
> **Explicitly Removed / Rejected (Do NOT Implement)**: Option B (Custom SMTP, Brevo/Resend accounts, `inviteUserByEmail`, `signInWithOtp`, 6-digit Email OTP, and Magic Link sign-in flows) is **out of scope and rejected**.

### 6.1 Supabase Auth & Security Perimeter

1. **Invite-Only Configuration (Supabase Dashboard → Authentication → Providers → Email)**:
   - `Enable Email provider`: **ON**
   - `Allow new users to sign up`: **OFF** (strictly Invite-Only — zero public registration)
   - `Confirm email`: **ON**
   - `Minimum password length`: **12 characters**
   - Custom SMTP: **OFF / Not Configured** (zero emails sent by Supabase)
   - Magic Link / Email OTP login: **Disabled in application** (no `signInWithOtp` endpoints or UI tabs)
2. **Initial Admin Bootstrap**: Created once via Supabase Dashboard (or one-time local bootstrap script) + SQL `INSERT INTO public.profiles (..., role = 'admin', viewer_tier = NULL, default_view = 'operational')`. Zero public HTTP bootstrap endpoint.
3. **Admin Route Guard (`/api/admin/users/*`)**:
   - Every handler authenticates the caller via user-scoped SSR client (`@supabase/ssr`), queries `profiles` to assert `role = 'admin' AND is_active = true`, and only then invokes server-only `supabaseAdmin` (`SUPABASE_SERVICE_ROLE_KEY` — **never** `NEXT_PUBLIC_*`).
   - Deactivating a user sets `profiles.is_active = false` (instant DB RLS revocation via `current_user_role()`) **and** calls `supabaseAdmin.auth.admin.updateUserById(uid, { ban_duration: '876000h' })` (invalidates refresh tokens).
4. **SSR Cookie & Middleware Protection**:
   - Sessions use `@supabase/ssr` `HttpOnly`, `Secure`, `SameSite=Lax` cookies refreshed in Next.js middleware (`src/middleware.ts`).
   - Unauthenticated requests to any route except `/login`, `/auth/accept-invite`, and `/robots.txt` redirect to `/login`.
   - `/settings` enforces `role = 'admin'` (and DB RLS enforces it independently).

### 6.2 Zero-SMTP Anti-Prefetch Invite & Password Reset Flow

1. **Admin Creates Invite (`/settings` → `POST /api/admin/users/invite`)**:
   - Admin enters `email`, `full_name`, `role`, and `viewer_tier` (`manager` or `head_of_procurement` when `role = 'viewer'`).
   - Server route verifies caller is active `admin`, calls:
     ```ts
     supabaseAdmin.auth.admin.generateLink({
       type: 'invite',
       email,
       options: { data: { full_name } },
     })
     ```
     which creates the user in `auth.users` and returns `data.properties.hashed_token` **without sending any email**.
   - Server upserts `public.profiles` with `(id, email, full_name, role, viewer_tier, default_view)` (`'executive'` for `head_of_procurement`, `'operational'` otherwise).
2. **Anti-Prefetch Safe Activation Link (Mandatory for Teams / LINE)**:
   - **NEVER** give the Admin Supabase's raw `action_link` (`https://<proj>.supabase.co/auth/v1/verify?...`) — Microsoft Teams URL preview bots, LINE link previewers, and Microsoft Defender Safe Links issue automatic `GET`/`HEAD` requests that **burn single-use tokens before the user clicks them**.
   - Instead, the API returns an app-hosted one-time link (shown **once** in a copy modal, never logged or persisted):
     `https://<app-domain>/auth/accept-invite?token_hash=<hashed_token>&type=invite`
   - Admin clicks `[คัดลอกลิงก์เชิญชวน]` and sends it to the colleague via Microsoft Teams or LINE.
3. **Human-Triggered Activation (`/auth/accept-invite`)**:
   - **`GET /auth/accept-invite`**: Renders a clean static confirmation button (`"ยืนยันการเข้าร่วมและตั้งรหัสผ่าน"`) and performs **zero** Supabase verification calls (`Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`). Teams/LINE prefetch bots hit only this inert page.
   - **Explicit User Click (`POST` / Client Submit)**:
     1. Calls `supabase.auth.verifyOtp({ token_hash, type: 'invite' })` to exchange the one-time token for an authenticated session.
     2. Immediately strips `token_hash` from browser address bar via `window.history.replaceState({}, '', '/auth/accept-invite')`.
     3. Prompts the user to set their password (`>= 12` chars) via `supabase.auth.updateUser({ password })`, then redirects to `/weekly`.
4. **Password Reset Flow (`POST /api/admin/users/[id]/reset-link`)**:
   - Identical zero-SMTP anti-prefetch pattern: Admin clicks `[สร้างลิงก์รีเซ็ตรหัสผ่าน]` -> `supabaseAdmin.auth.admin.generateLink({ type: 'recovery', email })` -> returns `https://<app-domain>/auth/accept-invite?token_hash=<hashed_token>&type=recovery` -> user clicks button -> `verifyOtp({ token_hash, type: 'recovery' })` -> sets new password.

### 6.3 Daily Sign-In & Optional TOTP 2FA

- **Primary Sign-In (`/login`)**: Email + Password via `supabase.auth.signInWithPassword({ email, password })`.
- **Optional TOTP 2FA (Native Supabase MFA)**:
  - Any user (strongly recommended for `admin`) may enroll Microsoft Authenticator or Google Authenticator from account security settings via `supabase.auth.mfa.enroll({ factorType: 'totp' })` + `challengeAndVerify()`.
  - If an enrolled verified TOTP factor exists after password sign-in (`aal1`), `/login` immediately prompts for the 6-digit authenticator code to elevate the session to `aal2` before granting app access.

---

## 7. Security Headers, Non-Indexability & Browser Hardening

### 7.1 `public/robots.txt` (or Next.js `app/robots.ts`)
```text
User-agent: *
Disallow: /
```

### 7.2 HTTP Security Headers (`next.config.ts` + Middleware Nonce)

Applied to **all** routes (`/:path*`):

| Header | Value | Rationale |
|---|---|---|
| `X-Robots-Tag` | `noindex, nofollow, noarchive, nosnippet` | Prevents search engines & link archivers from indexing internal dashboards. |
| `X-Frame-Options` | `DENY` | Prevents clickjacking / iframe embedding. |
| `X-Content-Type-Options` | `nosniff` | Prevents MIME-type sniffing. |
| `Referrer-Policy` | `no-referrer` | Prevents leaking internal routes, week keys, or `token_hash` query strings to external Power BI / SharePoint links. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), interest-cohort=()` | Disables unneeded browser APIs. |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Enforces HTTPS on Vercel production domain. |
| `Cache-Control` *(API, Auth, Print routes)* | `private, no-store` | Prevents shared/proxy caching of signed image URLs, internal notes, or printed briefs. |

### 7.3 Strict Content Security Policy (CSP)

Configured in middleware (production uses per-request cryptographic nonce for scripts; `'unsafe-eval'` permitted **only** when `NODE_ENV === 'development'`):

```text
default-src 'self';
script-src 'self' 'nonce-{NONCE}' 'strict-dynamic';
style-src 'self' 'unsafe-inline';
img-src 'self' blob: data: https://<SUPABASE_PROJECT_REF>.supabase.co;
font-src 'self';
connect-src 'self' https://<SUPABASE_PROJECT_REF>.supabase.co wss://<SUPABASE_PROJECT_REF>.supabase.co;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none';
upgrade-insecure-requests;
```

> **Compatibility Notes**:
> - `img-src` includes `blob: data:` strictly for the client-side HTML5 Canvas Quick Blur/Redact preview & WebP encoder, plus `https://<SUPABASE_PROJECT_REF>.supabase.co` for 15-minute Signed URLs.
> - `font-src 'self'` works with zero external CDN requests because `IBM Plex Sans Thai`, `IBM Plex Sans`, and `IBM Plex Mono` are self-hosted via `next/font/google`.

---

## 8. RLS, Atomicity & Security Verification Test Matrix

Every item below must pass in automated SQL (`pgTAP` / Supabase test runner) and integration tests before production deployment:

| ID | Category | Test Case | Expected Result |
|---|---|---|---|
| **T-01** | `anon` Lockout | `anon` queries all 15 tables, calls all 3 RPCs + `get_team_roster()`, accesses Storage. | 0 rows / `42501` permission denied everywhere. |
| **T-02** | `viewer` Internal Isolation | `viewer` runs `SELECT` on `milestones`, `tasks`, `issues`, `deliverables`, `routine_runs`, `cycle_entities`, `comments` containing mixed `team_internal` & `leadership_visible` rows. | Strictly `leadership_visible` rows returned; 0 `team_internal` rows leaked. |
| **T-03** | `viewer` Draft & Internal Notes | `viewer` queries `weekly_snapshots` (with 1 `draft`, 1 `published`) and `snapshot_internal_notes`. | Sees ONLY `published` snapshot; 0 rows from `snapshot_internal_notes` (`INSERT`/`UPDATE`/`DELETE` also rejected). |
| **T-04** | `viewer` Profile Email Privacy | `viewer` selects `profiles` directly and calls `get_team_roster()`. | `profiles` returns ONLY own row; `get_team_roster()` returns all active display names/roles with **no `email` column**. |
| **T-05** | `viewer` Polymorphic Comment Guard | `viewer` tries `SELECT`/`INSERT` on `comments` targeting a `draft` snapshot or `team_internal` task, and tries `UPDATE` to flip `is_resolved` or `is_followup_flag` on own comment; `editor` tries `INSERT` with `visibility='team_internal'` AND `is_followup_flag=true`. | `viewer` `SELECT` returns 0 rows; forbidden `INSERT`/`UPDATE` rejected; editing own `body` on a published-snapshot comment succeeds; `editor` internal follow-up flag rejected by `comments_followup_visibility_chk`. |
| **T-06** | `viewer` Action Item & Internal Leak Guard | `viewer` inserts `action_items` linked to `published` snapshot (`status='open'`), then tries `draft` snapshot, `UPDATE`/`DELETE`; `editor` tries `INSERT` into `action_items` with `source_comment_id` pointing to a `team_internal` comment. | Published `INSERT` succeeds; `draft` `INSERT`, `status='done'` `INSERT`, `UPDATE`, `DELETE`, and internal `source_comment_id` link all rejected. |
| **T-07** | `viewer` Write & RPC Lockout | `viewer` attempts `INSERT`/`UPDATE`/`DELETE` on operational tables and executes `prepare_weekly_draft`, `publish_weekly_snapshot`, `clone_cycle`, `ensure_weekly_routine_run`. | All mutations and RPCs rejected (`42501`). |
| **T-08** | `editor` Admin Boundary | `editor` attempts to set `workstreams.status = 'archived'`, `DELETE` a workstream, `UPDATE workspace_settings`, change another user's `profiles.role`, `DELETE` a Storage object referenced by a captured deliverable / published snapshot, or call `/api/admin/*`. | All rejected at DB/Storage RLS, trigger, or route guard; normal operational edits, uncaptured Storage deletes, and RPCs succeed; `admin` Emergency Purge succeeds. |
| **T-09** | Immediate Deactivation | `admin` sets `profiles.is_active = false` for an `editor` holding a valid unexpired JWT; that user immediately queries `tasks`. | Returns 0 rows (`current_user_role()` resolves to `NULL`); RPCs return `42501`. |
| **T-10** | Storage Direct Bypass | `viewer` calls Supabase Storage API directly for a `leadership_visible` AND a `team_internal` object path; also requests `/api/deliverables/signed-urls` for a `team_internal` deliverable and a `draft` snapshot path. | Direct Storage API denied; `/api/deliverables/signed-urls` returns `403/404` for `team_internal` & `draft` paths, and returns 900s Signed URL with `Cache-Control: private, no-store` ONLY for authorized `leadership_visible` / `published` paths. |
| **T-11** | Delta Capture (Mid-Week Publish) | Publish `2026-W51` on Thu Dec 17 15:00 -> complete Task X on Fri Dec 18 11:00 -> prepare & publish `2026-W52` on Thu Dec 24. | Task X is NOT in W51, IS captured in W52 (`captured_in_snapshot_id = W52.id`), and W51 tasks are NOT duplicated in W52. |
| **T-12** | Carry-Over Scope & Idempotency | Before publish: 1 `backlog` task, 1 `todo` task (active ws), 1 `in_progress` task (maintenance ws), 1 `blocked` task (archived ws), 1 `done` task, 1 `open` issue (active ws), 1 `resolved` issue. Run `publish_weekly_snapshot`. | `carry_over_count` increments by `+1` ONLY on the active `todo` task, maintenance `in_progress` task, and active `open` issue (`backlog`, `done`, `resolved`, and `archived` workstream remain `0`). Frozen snapshot records pre-increment counts; re-calling publish is rejected. |
| **T-13** | Post-Publish Immutability | After publish, `editor` updates `headline`, `featured_deliverable_ids` (valid subset), and `snapshot_internal_notes.notes`; then attempts to direct-`INSERT` a `published` snapshot, flip `status='draft'`, mutate `leadership_payload`, mutate `internal_payload`, `DELETE` `snapshot_internal_notes` (to bypass via `DELETE + INSERT`), add a `team_internal` deliverable ID to `featured_deliverable_ids`, or `DELETE` the snapshot. | Editorial edits succeed (`status` stays `'published'`); all 7 forbidden mutations are rejected by RLS/triggers. |
| **T-14** | `clone_cycle` Integrity | Run `clone_cycle(q4_id, 'Q1 2027')` with 10 distributors at varied stages/statuses/notes/links. | New cycle is `is_active = true` (source set `is_active = false`), has 10 entities preserving `display_name`, `alias_code`, `owner_id`, `visibility`, `sort_order`; all reset to Stage 1, `reconciliation_status = 'not_checked'`, `variance_note = NULL`, `external_link = NULL`, `last_checked_at = NULL`, `checked_by = NULL`, `due_date = NULL`. |
| **T-15** | Zero Financial Columns | Query `information_schema.columns` across `public` schema for names matching `(amount|baht|thb|price|cost|rebate_val|revenue|currency|money)`. | 0 matching columns; `leadership_payload` contains zero `team_internal` items. |
| **T-16** | Headers & Crawlers | Fetch `/robots.txt`, `/login`, `/weekly`, and `/api/deliverables/signed-urls`. | `/robots.txt` disallows `/`; responses include `X-Robots-Tag: noindex, nofollow...`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and strict `CSP`. |
| **T-17** | Locked Option A Auth & Viewer Default | (a) Call public `auth.signUp`; (b) `GET /auth/accept-invite?token_hash=<valid>&type=invite` twice (simulating Teams/LINE bot prefetch) then submit human activation; (c) Sign in as `viewer` and visit `/weekly`. | (a) Sign-up rejected; (b) `GET` requests do NOT consume token, human submit activates account once & sets password, replay fails; (c) `viewer` lands on Latest Published Snapshot with 1-click `Live` tab (`leadership_visible` only). |
