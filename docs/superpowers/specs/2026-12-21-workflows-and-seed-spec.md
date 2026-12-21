# Domain Workflows, Seed Data, Microcopy & Phase 2 Parallel Build Plan — Cadence

- **Document Role**: Companion Domain Specification to [2026-12-21-weekly-work-tracker-design.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-weekly-work-tracker-design.md)
- **Date**: 2026-12-21
- **Owner**: `domain-planner`
- **Status**: Final Pre-Approval Blueprint — Locked Decisions (Auth Option A + Viewer Latest-Published Default Option A)
- **Companion Blueprints**:
  - Database, RLS & Security: `2026-12-21-db-rls-security-blueprint.md` (`@spec-architect`)
  - Editorial Design System & UI Blueprint: `2026-12-21-editorial-design-system.md` (`@ui-designer`)

---

## Core Invariants (Cross-Spec Alignment Contract)

Every workflow, seed record, and microcopy string in this document obeys these non-negotiable invariants:

1. **Zero Financial / Baht Figures**: No monetary amounts, PO values, sales totals, rebate percentages, or currency numbers exist anywhere in the schema, UI, seed data, qualitative notes, or PDF exports. Exact Partnership rebate math stays exclusively in the owner's Excel files inside company storage.
2. **Airtight Visibility Separation (`team_internal` vs `leadership_visible`)**: Enforced in PostgreSQL RLS, frozen into separate storage (`weekly_snapshots.leadership_payload` vs `snapshot_internal_notes.internal_payload`), and hard-veiled in **Meeting Mode** even when an `admin` or `editor` previews a `draft` snapshot.
3. **Timezone & ISO Week Standard**: All ISO weeks (`YYYY-Www`, Monday `00:00:00` – Sunday `23:59:59.999`), day-age counters (`ค้าง X วัน`), and meeting-day nudges use **`Asia/Bangkok` (`UTC+07:00`)** and ISO week-year (`IYYY-"W"IW`) so year boundaries (e.g., `2026-W53` spanning 28 Dec 2026 – 3 Jan 2027) never misclassify items.
4. **Canonical Enums (Shared Across All Blueprints)**:
   - `profiles.role`: `admin | editor | viewer`
   - `profiles.viewer_tier`: `manager | head_of_procurement | null`
   - `profiles.default_view`: `operational | executive`
   - `workstreams.status`: `active | maintenance | archived`
   - `workstreams.health`: `on_track | at_risk | blocked`
   - `milestones.status`: `planned | in_progress | completed`
   - `tasks.status`: `backlog | todo | in_progress | blocked | done`
   - `issues.category`: `bug | data_quality | dependency | scope_change`
   - `issues.severity`: `low | medium | high | critical`
   - `issues.status`: `open | in_progress | resolved`
   - `deliverables.deliverable_type`: `screenshot | before_after | link`
   - `routine_runs.status`: `pending | completed | completed_with_issues | skipped`
   - `cycle_entities.reconciliation_status`: `not_checked | matched | mismatch`
   - `weekly_snapshots.status`: `draft | published`
   - `action_items.status`: `open | done`
   - `comments.target_type`: `snapshot | workstream | task | issue | deliverable`
   - `visibility`: `team_internal | leadership_visible`
   - `workspace_settings.viewer_default_landing` *(Locked Decision #2 — Option A)*: `'latest_published'` (Viewers land on Latest Published Snapshot with 1-click `Live` tab; Option B live-default rejected)
5. **Anti-AI Copy Hygiene**: Zero emoji icons in UI labels, section headings, badges, or PDFs. All visual markers use 1.5px Lucide icons alongside crisp Thai + English hybrid text.
6. **Locked Auth Perimeter (Locked Decision #1 — Option A)**: Invite-only **Email + Password (+ optional TOTP 2FA) ONLY**. Zero custom SMTP, NO Magic Link / Email OTP. Admin generates anti-prefetch one-time setup/reset links (`/auth/accept-invite?token_hash=...`) in `/settings` and sends manually via Teams/LINE (strictly 2 free cloud accounts: Vercel + Supabase).

---

## 1. End-to-End Operational State Machines & Edge Cases

### 1.1 Weekly Check-in Lifecycle

```mermaid
stateDiagram-v2
    [*] --> LiveWorking : "Start of ISO Week (Mon 00:00 BKK)"
    LiveWorking --> DraftPrepared : "admin/editor calls prepare_weekly_draft(week_key)"
    DraftPrepared --> DraftPrepared : "Edit headline / internal notes / featured picks / Refresh live data"
    DraftPrepared --> DraftMeetingPreview : "Toggle Meeting Mode ON (admin/editor only)"
    DraftMeetingPreview --> DraftPrepared : "Exit Meeting Mode"
    DraftPrepared --> PublishedImmutable : "admin/editor calls publish_weekly_snapshot(snapshot_id)"
    PublishedImmutable --> PublishedImmutable : "Edit Published Notes (headline, internal notes, featured picks, append comments/action_items)"
    PublishedImmutable --> NextWeekLive : "Carry-over incremented (+1) & open Action Items surface next week"
```

#### Stage A — Live Working State (`/weekly` Live Mode)
Aggregates live database tables across all workstreams where `workstreams.status IN ('active', 'maintenance')` (never `archived`).

- **Workstream Health Grid**: Shows `active` and `maintenance` workstreams ordered by `sort_order ASC`.
- **3-Column Live Weekly Diff**:
  1. **ทำเสร็จรอบนี้ (Completed This Cycle)**:
     - `tasks` with `status = 'done'` AND `captured_in_snapshot_id IS NULL`.
     - `issues` with `status = 'resolved'` AND `captured_in_snapshot_id IS NULL`.
     - `routine_runs` for current `week_key` with `status IN ('completed', 'completed_with_issues')`.
  2. **กำลังดำเนินการ / งานค้างต่อ (In Progress & Carry-over)**:
     - `tasks` with `status IN ('todo', 'in_progress', 'blocked')` across `active` & `maintenance` workstreams.
     - Explicitly **EXCLUDES** `tasks.status = 'backlog'` (future roadmap) and `archived` workstreams.
     - Sort order: `carry_over_count DESC`, then `status` priority (`blocked` > `in_progress` > `todo`), then `due_date ASC NULLS LAST`.
     - Carry-over badge rendered only when `carry_over_count >= 1` (`ค้างมา X สัปดาห์`).
  3. **ปัญหา / ติดขัด (Blockers & Open Issues)**:
     - `issues` with `status IN ('open', 'in_progress')` across `active` & `maintenance` workstreams.
     - Live age computed in Bangkok calendar days: `(CURRENT_DATE_BKK - DATE(opened_at AT TIME ZONE 'Asia/Bangkok'))` → `เปิดวันนี้` (`0`) or `ค้าง X วัน` (`>= 1`).
     - Also includes escalated `routine_runs` for current `week_key` where `status = 'completed_with_issues'` (see §1.2).
- **Meeting-Day Nudge (`admin` / `editor` only)**:
  - Driven by `workspace_settings.weekly_meeting_day` (`0=Sun, 1=Mon, ..., 5=Fri, 6=Sat`; default `5` = Friday).
  - If today's Bangkok weekday is `>= weekly_meeting_day` (or any day when a `draft` already exists) and current ISO week has no `published` snapshot, show a calm inline prompt: `"พร้อมสรุปรอบสัปดาห์ {week_key} แล้ว"` + `[เตรียมสรุปรอบสัปดาห์]`.
  - If the **previous** ISO week (`current_week - 1`) has no `published` snapshot (e.g., Monday morning catch-up after a skipped Friday), also expose secondary option `"สรุปสัปดาห์ก่อน ({prev_week_key}) ที่ยังไม่ได้ปิดรอบ"`.

#### Stage B — Prepare Draft (`prepare_weekly_draft(week_key)`)
- **Allowed Target `week_key`**:
  - Current ISO week (`current_week_key`), OR
  - Immediately preceding ISO week (`prev_week_key`) ONLY IF no `published` snapshot exists for it yet.
  - **Blocked**: Future ISO weeks (`week_key > current_week_key`), weeks older than `prev_week_key` (prevents accidental retroactive pollution), or any `week_key` that already has `status = 'published'`.
- **Delta Cutoff Window (Zero Dropped Mid-Week Tasks)**:
  - Computes `cutoff_at`:
    - If `week_key = current_week_key`: `cutoff_at = now()`
    - If `week_key = prev_week_key`: `cutoff_at = (week_end + interval '1 day' - interval '1 millisecond') AT TIME ZONE 'Asia/Bangkok'` (Sunday `23:59:59.999+07:00`).
  - Staged completed/resolved delta set:
    - `tasks`: `status = 'done'` AND `captured_in_snapshot_id IS NULL` AND `completed_at <= cutoff_at` (within `active` & `maintenance` workstreams).
    - `issues`: `status = 'resolved'` AND `captured_in_snapshot_id IS NULL` AND `resolved_at <= cutoff_at` (within `active` & `maintenance` workstreams).
    - `deliverables`: `captured_in_snapshot_id IS NULL` AND (`(created_at <= cutoff_at AND week_key <= target_week_key)` OR `week_key = target_week_key`) (within `active` & `maintenance` workstreams — prevents future-tagged deliverables from being captured early).
  - **Why Friday-evening / weekend work is NEVER dropped**:
    - Suppose `2026-W51` is published on Friday at `16:00 BKK`. Task X is marked `done` on Friday at `19:00 BKK` (still inside W51 calendar bounds, but after W51 publish). Task X retains `captured_in_snapshot_id IS NULL`.
    - On the following Friday (`2026-W52`), `prepare_weekly_draft('2026-W52')` queries `captured_in_snapshot_id IS NULL AND completed_at <= now()`. Task X matches and is automatically captured in `2026-W52`.
    - Conversely, if the team forgot W51 and prepares `2026-W51` late on Monday `2026-W52` at `10:00 BKK`, `cutoff_at` caps at W51 Sunday `23:59:59.999 BKK`, so work finished Monday morning (`09:30 BKK`) stays uncaptured for `2026-W52`.
- **Re-preparing / Refreshing an Existing Draft**:
  - If a `draft` row already exists for `week_key`, calling `prepare_weekly_draft(week_key)` refreshes staged live preview payload while **preserving** the team's existing `headline`, `snapshot_internal_notes.notes`, and featured deliverable selections.
  - Note: `prepare_weekly_draft` NEVER stamps `captured_in_snapshot_id` and NEVER increments `carry_over_count`. Only Publish mutates operational tables.

#### Stage C — Preview Draft Safely in Meeting Mode
Allows Owner/BA to run the live weekly meeting off a `draft` before clicking Publish.
- **Role Gate**: Only `admin` / `editor` can load a `draft` snapshot (`viewer` is blocked by RLS on `weekly_snapshots.status = 'published'`).
- **Hard Privacy Veil when `meetingMode = true` on a Draft**:
  1. **Zero `team_internal` Rendering**: Component queries/filters strip all `visibility = 'team_internal'` tasks, issues, deliverables, routine runs, cycle entities, and comments from both screen DOM and serialized client props.
  2. **Zero `snapshot_internal_notes` Rendering**: Neither `notes` nor `internal_payload` is rendered anywhere in the DOM while Meeting Mode is active.
  3. **Zero Edit/Publish Chrome**: Navigation rail, draft editor form, "Publish & Close Week" CTA, and item edit/delete buttons are hidden. Only the slim Meeting Mode top bar remains (`Draft Preview · Meeting Mode`, `Executive | Operational`, `Mask Aliases`, `Exit Meeting Mode`, and `← / →` keyboard navigation).
  4. **Alias Mask Default**: Entering Meeting Mode applies `workspace_settings.default_mask_aliases` (or keeps `true` if already enabled; never auto-unmasks).

#### Stage D — Publish & Close Week (`publish_weekly_snapshot(snapshot_id)`)
Executes inside a **single atomic PostgreSQL transaction** (`admin` or `editor` only; guarded by global publish advisory lock and transaction-local GUC `cadence.allow_snapshot_publish` so direct `UPDATE status = 'published'` bypassing the RPC is blocked by trigger).

1. **Lock & Pre-flight Validation**:
   - Acquire global publish advisory lock and lock target `weekly_snapshots` row (`FOR UPDATE`).
   - Assert `status = 'draft'`. (If already `'published'`, return explicit conflict error — never re-run.)
   - Assert `TRIM(COALESCE(headline, ''))` has at least 5 characters so executive briefs are never published blank.
   - Ensure active `routine_templates` for `week_key` have their run state included (existing `routine_runs` row or virtual `pending` entry if untouched).
2. **Compute `cutoff_at` & Build Fresh Visibility-Separated Payloads** (`LEAST(now(), week_end_bkk)` — **MUST capture pre-increment `carry_over_count` BEFORE Step 6** so a task created during `W51` is recorded as `carry_over_count = 0` inside `W51`'s historical snapshot and becomes `carry_over_count = 1` for `W52`):
   - **`weekly_snapshots.leadership_payload` (`leadership_visible` ONLY)**:
     - `schema_version`: `1`, `week_key`, `week_start`, `week_end`, `captured_at`, `cutoff_at`, `summary_metrics` (workstream counts by health, completed/active/carry-over task counts, open/resolved issue counts, `routine_anomaly_count`, `deliverables_count`).
     - `workstreams[]`: all `active` & `maintenance` workstreams (`id`, `slug`, `name`, `status`, `health`, `current_phase`, `progress_percent`, `owner_id`, `owner_name`, `primary_link`, `enabled_modules`, `sort_order`), each embedding its `leadership_visible` operational detail:
       - `milestones[]`: `id`, `title`, `description`, `target_date`, `progress_percent`, `manual_progress`, `status`, `sort_order`.
       - `completed_tasks[]`: `status = 'done'`, `captured_in_snapshot_id IS NULL`, `completed_at <= cutoff_at`.
       - `active_tasks[]`: `status IN ('todo', 'in_progress', 'blocked')` (excluding `backlog`), `created_at <= cutoff_at`, with pre-increment `carry_over_count`, `owner_name`, `due_date`, `milestone_id`.
       - `open_issues[]`: `status IN ('open', 'in_progress')`, `opened_at <= cutoff_at`, with frozen `age_days`, `waiting_on`, `severity`, `category`, pre-increment `carry_over_count`.
       - `resolved_issues[]`: `status = 'resolved'`, `captured_in_snapshot_id IS NULL`, `resolved_at <= cutoff_at`.
       - `routine_runs[]`: runs for `week_key` including full `step_states`, `status`, `notes`, `performed_by_name`, `completed_at`, PLUS `history_12w` (`[{ week_key, status }]`, where prior weeks with no recorded run emit `null` and untouched active week emits `'pending'`) for 12-week historical strip replay. Even if nobody opened Procurement Routine before publish, active `routine_templates` on workstreams with `enabled_modules.weekly_routine = true` emit a virtual `'pending'` entry plus `history_12w` so historical continuity is never lost.
       - `cycles[]`: active `cycle_definitions` (stages array) + `summary` (`total`, `matched`, `mismatch`, `not_checked`, `ready_for_head`, `ready_for_meeting`, `stage_counts`) + `entities[]` containing **BOTH `display_name` AND `alias_code`** (enabling post-hoc Alias Mask toggle in historical UI & Print PDF), `current_stage_id`, `current_stage_label`, `reconciliation_status`, `last_checked_at`, `checked_by_name`, `variance_note`. **Zero financial fields.**
     - `deliverables[]` (top-level): all `leadership_visible` deliverables (`captured_in_snapshot_id IS NULL` AND (`(created_at <= cutoff_at AND week_key <= target_week_key)` OR `week_key = target_week_key`)) storing `id`, `workstream_id`, `workstream_name`, `title`, `caption`, `deliverable_type`, `image_path`, `before_image_path`, `external_url`, `week_key`, `is_featured`. *(Raw private storage paths only — NEVER store temporary Signed URLs in JSONB. **Rendering Source of Truth**: on `draft` and `published` snapshots across UI, Meeting Mode, and Print PDF, `weekly_snapshots.featured_deliverable_ids` is the authoritative source of truth for featured picks, overriding frozen `deliverables[i].is_featured` after post-publish edits; Live mode reads `deliverables.is_featured`.)*
   - **`snapshot_internal_notes.internal_payload` (`team_internal` ONLY)**:
     - Mirrors the identical `workstreams[]` + `deliverables[]` schema filtered strictly to `visibility = 'team_internal'`.
3. **Freeze `snapshot_internal_notes.internal_payload` FIRST** (before flipping parent snapshot status to `'published'`, respecting the immutability trigger on `snapshot_internal_notes`, while preserving `notes`). Strictly RLS-locked to `admin`/`editor` (and `DELETE` blocked once parent is `'published'`).
4. **Freeze `leadership_payload` & Mark Snapshot Published**:
   - Set `cutoff_at`, `leadership_payload`, cleaned `featured_deliverable_ids` (validated subset of `leadership_payload.deliverables`), `status = 'published'`, `published_by = auth.uid()`, `published_at = now()`, `updated_at = now()`.
5. **Stamp Delta Capture (`captured_in_snapshot_id = snapshot_id`)**:
   - Stamped on every `done` task (`completed_at <= cutoff_at`), `resolved` issue (`resolved_at <= cutoff_at`), and captured deliverable (`(created_at <= cutoff_at AND week_key <= target_week_key) OR week_key = target_week_key`) in `active` & `maintenance` workstreams (both `leadership_visible` and `team_internal`).
6. **Increment Carry-Over Counters (Strictly Scoped & Idempotent)**:
   - **Tasks**: Increment `carry_over_count = carry_over_count + 1` and set `last_carried_week_key = v_week_key` ONLY where:
     - `tasks.status IN ('todo', 'in_progress', 'blocked')`
     - `tasks.created_at <= cutoff_at` *(prevents Monday tasks in W52 from being carried over by a late W51 publish)*
     - parent `workstreams.status IN ('active', 'maintenance')`
     - `last_carried_week_key IS DISTINCT FROM v_week_key`
     - **NEVER incremented** on `tasks.status = 'backlog'`, `tasks.status = 'done'`, or tasks in `archived` workstreams.
   - **Issues**: Increment `carry_over_count = carry_over_count + 1` and set `last_carried_week_key = v_week_key` ONLY where:
     - `issues.status IN ('open', 'in_progress')`
     - `issues.opened_at <= cutoff_at`
     - parent `workstreams.status IN ('active', 'maintenance')`
     - `last_carried_week_key IS DISTINCT FROM v_week_key`
     - **NEVER incremented** on `issues.status = 'resolved'` or issues in `archived` workstreams.

#### Stage E — Post-Publish Editorial Note Edits (Immutable Record of Record)
> **Builder-Check Refinement over Master Draft §6/§9**: Instead of reverting a published snapshot back to `draft` (which would briefly vanish from Viewers and risk carry-over ambiguity), post-publish edits use an explicit **"แก้ไขหมายเหตุหลังเผยแพร่ (Edit Published Notes)"** mode that keeps `status = 'published'` permanently and locks `leadership_payload` & `internal_payload` via PostgreSQL triggers.

- **Permitted Post-Publish Changes (`admin` / `editor`)**:
  1. Edit `weekly_snapshots.headline` (fix typos, sharpen executive takeaway).
  2. Edit `weekly_snapshots.featured_deliverable_ids` (authoritative rendering source of truth for snapshot featured visuals across UI, Meeting Mode, and Print PDF; must be a subset of `leadership_payload.deliverables` — DB trigger rejects any invalid or `team_internal` ID).
  3. Edit `snapshot_internal_notes.notes` (record post-meeting team takeaways; invisible to Viewers; `internal_payload` stays locked and row deletion is blocked once published).
  4. Append/update `action_items` and `comments` linked to `snapshot_id`.
- **Forbidden Post-Publish Changes**:
  - Cannot revert `status` from `'published'` to `'draft'`.
  - Cannot delete a `'published'` snapshot.
  - Cannot mutate frozen `leadership_payload` operational facts (workstream health, tasks, issues, routine runs, cycle entities) or `published_at`.
  - Never re-triggers `carry_over_count` increment (double-protected by immutable state + `last_carried_week_key`).
- **Audit Indicator**: Updates `weekly_snapshots.updated_at`. If `updated_at > published_at + interval '1 minute'`, UI shows subtle metadata `"แก้ไขหมายเหตุล่าสุดเมื่อ {date}"` beside `"เผยแพร่เมื่อ {published_at}"`.

#### Stage F — Next-Week Action Item Follow-up Surfacing & Edge Cases
- Any `action_items` row with `status = 'open'` surfaces at the top of `/weekly` (Live, Draft, Meeting Mode, Executive View, Operational View, and Print PDF) in the **"ติดตามจากสัปดาห์ก่อน (Follow-up from Previous Weeks)"** banner.
- Each item shows: origin week badge (`จาก W50`), `raised_by_label` (`Head of Procurement` / `Manager`), optional workstream pill, owner, `due_week`, and (for `admin`/`editor` outside Meeting Mode) 1-click `[ปิดรายการ]` (`status = 'done'`, `resolved_at = now()`).
- **Task / Issue Reopen Edge Cases**:
  - **Reopened BEFORE publish**: Moving a task from `done` → `in_progress` clears `completed_at = NULL`. It is excluded from Completed and counted as active.
  - **Reopened AFTER publish**: Moving a task that already has `captured_in_snapshot_id = snap_W50` back to `in_progress` clears `completed_at = NULL` and clears `captured_in_snapshot_id = NULL` on the live row (leaving `W50`'s frozen `leadership_payload` intact as historical truth). When finished again in `W51`, it captures cleanly in `W51`.
  - **Task demoted to `backlog`**: Stops carrying over on future publishes and disappears from the Weekly Diff until promoted back to `todo` / `in_progress`.
  - **Deleted storage image in historical snapshot**: Server Signed URL resolver returns `null` for missing storage objects; historical UI and Print PDF display a graceful neutral placeholder `"ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว"` without throwing an error.
  - **Archived workstream in historical snapshot**: Archiving a workstream stops future weekly capture/carry-over, while older published snapshots continue rendering its frozen card cleanly from `leadership_payload`.

---

### 1.2 Weekly Routine Lifecycle (Procurement Dashboard)

```mermaid
stateDiagram-v2
    [*] --> Pending : "Auto-ensured from active routine_template on week access"
    Pending --> Pending : "Toggle step checkboxes / update notes"
    Pending --> Completed : "All required steps checked + Save Completed"
    Pending --> CompletedWithIssues : "Anomaly noted (non-empty notes required) -> Escalate to Weekly Diff"
    Pending --> Skipped : "Holiday / no refresh (non-empty reason required)"
    CompletedWithIssues --> Completed : "Anomaly resolved within same week"
```

#### Auto-Creating Weekly Runs from Active Template
- **Trigger**: Lazy-ensure whenever an `admin` or `editor` loads:
  1. `/weekly` (Live Mode) or `prepare_weekly_draft(week_key)`, OR
  2. `/workstreams/[slug]` where `enabled_modules.weekly_routine = true` (Procurement Dashboard).
- **Idempotent Creation** (`ensure_weekly_routine_run(p_template_id, p_week_key)` — strictly `admin`/`editor` only): For each `routine_templates` row with `is_active = true` belonging to an `active`/`maintenance` workstream:
  - Execute `INSERT INTO routine_runs (template_id, workstream_id, week_key, status, step_states, visibility) VALUES (...) ON CONFLICT (template_id, week_key) DO NOTHING`.
  - `step_states` copies an **independent snapshot** of `routine_templates.steps`:
    ```json
    [
      {
        "step_id": "proc_step_1",
        "order": 1,
        "title": "ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์",
        "is_required": true,
        "checked": false,
        "checked_at": null,
        "checked_by": null
      }
    ]
    ```
  - Default `visibility = 'leadership_visible'` so leadership sees routine execution reliability in Operational View & Workstream Detail.
- **Viewer Safety Rule**: A `viewer` opening `/weekly` (Live) or `/workstreams/procurement-dashboard` NEVER triggers a write. If no `routine_runs` row exists yet for the current week, the UI displays a read-only placeholder state (`รอดำเนินการ · 0/5 ขั้นตอน`) derived from the active template.

#### Editing Templates Without Breaking Historical Runs
- Because every `routine_runs` row stores its own copied `step_states` array (keyed by immutable `step_id`, including each step's `title` and `order` at creation time):
  - Adding, renaming, reordering, or removing steps in `routine_templates.steps` **never mutates** historical `routine_runs` or past `weekly_snapshots.leadership_payload`.
  - For the **current week's `pending` run** (if already created before the template edit):
    - Existing checked states remain untouched by default.
    - UI shows a non-intrusive banner: `"Template มีการแก้ไขใหม่"` with a 1-click `[อัปเดตขั้นตอนให้ตรง Template]` action that preserves `checked = true` for matching `step_id`s and appends new steps as unchecked.
  - Setting `routine_templates.is_active = false` stops creating future runs while preserving all past runs in the 12-week consistency strip.

#### Completion, `completed_with_issues` Escalation & 12-Week Strip
- Checking/unchecking a step updates `step_states[i].checked`, `checked_at`, `checked_by`, and `routine_runs.performed_by`.
- Marking `status = 'completed'` requires all `is_required = true` steps to be checked and stamps `completed_at = now()`.
- Marking `status = 'completed_with_issues'` or `'skipped'` **requires non-empty `notes`** (min 5 chars) explaining the anomaly or holiday reason.
- **Automatic Escalation of `completed_with_issues` to Weekly Diff**:
  1. Procurement Workstream Card displays amber status chip (`Clean {week_key}: พบประเด็น`).
  2. Weekly Diff **Blockers & Open Issues** column automatically includes an escalated anomaly card tagged `Routine · Procurement` displaying `routine_runs.notes`, performer, and timestamp (for Live, Draft, Published replay, and Print PDF).
  3. **1-Click Promote to Issue (`admin`/`editor`)**: If an anomaly requires multi-week follow-up (e.g., broken SAP job or recurring malformed vendor batch), clicking `[สร้าง Issue ติดตามต่อ]` opens the New Issue drawer pre-filled with `workstream_id = procurement`, `category = 'data_quality'`, `title = "Routine Anomaly ({week_key}): ..."`, and `description = routine_runs.notes`.
- **12-Week Consistency Strip**:
  - Always plots the trailing 12 ISO weeks ending at the active/viewed `week_key` (oldest left → viewed week right).
  - Visual states (aligned 1:1 with `editorial-design-system.md` §3.6 and `history_12w`): Green solid + `Check` (`completed`), Amber solid + `AlertCircle` (`completed_with_issues`), Muted stone solid + `Minus` (`skipped`), Hollow dashed border + hollow dot (`pending` — active/untouched run), and Muted warm canvas empty cell `#F8F7F4` (`null` — no run recorded in prior weeks before template creation/adoption).

---

### 1.3 Periodic / Cycle Matrix Lifecycle (Partnership Dashboard)

#### 7-Stage Pipeline Progression
Default `cycle_definitions.stages` JSONB structure (customizable per cycle while keeping stable `id` keys):

| Order | `stage.id` | Thai Label (`label`) | Short Label (`short_label`) | `counts_as_ready_for_head` | `is_terminal` |
|---:|---|---|---|:---:|:---:|
| 1 | `stage_1` | `รอไฟล์ Excel` | `รอไฟล์` | `false` | `false` |
| 2 | `stage_2` | `ได้รับไฟล์` | `รับไฟล์แล้ว` | `false` | `false` |
| 3 | `stage_3` | `กำลังคำนวณ/ตรวจเงื่อนไข` | `กำลังคำนวณ` | `false` | `false` |
| 4 | `stage_4` | `ตรวจทานแล้ว` | `ตรวจทานแล้ว` | `false` | `false` |
| 5 | `stage_5` | `ส่ง Manager` | `ส่ง Manager` | `false` | `false` |
| 6 | `stage_6` | `ส่ง Head of Procurement` | `ส่ง Head` | `true` | `false` |
| 7 | `stage_7` | `พร้อมเข้า Partner Meeting` | `พร้อมประชุม` | `true` | `true` |

- **Transition Flexibility**: Forward and backward stage jumps are permitted (e.g., bouncing from `stage_5` back to `stage_3` when a distributor sends a revised quarterly file or Manager requests a condition check).
- **Soft Reconciliation Guardrail**: When advancing a distributor to `stage_5` (`ส่ง Manager`), `stage_6` (`ส่ง Head of Procurement`), or `stage_7` (`พร้อมเข้า Partner Meeting`) while `reconciliation_status IN ('not_checked', 'mismatch')`, display a non-blocking inline confirmation dialog: `"สถานะ Reconciliation ของรายการนี้ยังเป็น {status} — ยืนยันการเปลี่ยนขั้นหรือไม่?"`. Owner/BA can confirm if intentionally escalating a known mismatch for leadership decision.
- **Stage Deletion Protection**: Removing a stage from `cycle_definitions.stages` is blocked if any `cycle_entities` row currently references that `stage.id`.

#### Non-Financial Reconciliation Lifecycle (ZERO Baht Figures)
- Enum: `not_checked | matched | mismatch`.
- **State Transition Rules**:
  - `any -> matched`: Sets `last_checked_at = now()`, `checked_by = auth.uid()`. If transitioning from `mismatch -> matched`, prompt editor to update `variance_note` with a short qualitative resolution note.
  - `any -> mismatch`: Sets `last_checked_at = now()`, `checked_by = auth.uid()`. **Requires non-empty `variance_note`** describing the qualitative discrepancy cause (e.g., `"PO ปลายเดือนยังไม่เข้า SAP — รอเทียบไฟล์รอบถัดไป"`).
  - `any -> not_checked`: Clears `last_checked_at = NULL` and `checked_by = NULL` (used when a fresh distributor file arrives and invalidates the prior check).
- **Anti-Confidentiality Guardrail**:
  - Database schema contains zero numeric/currency columns on `cycle_entities`.
  - Input helper text under `variance_note` explicitly states: `"ระบุเฉพาะสาเหตุเชิงคุณภาพ (เช่น PO ยังไม่เข้า SAP, เงื่อนไขยังไม่ตรง) — ห้ามระบุตัวเลขยอดซื้อหรือจำนวนเงินบาท"`.
- **Executive Aggregate Summary Calculation** (over `leadership_visible` rows in active cycle):
  - `total`: total rows
  - `matched`: `reconciliation_status = 'matched'`
  - `mismatch`: `reconciliation_status = 'mismatch'`
  - `not_checked`: `reconciliation_status = 'not_checked'`
  - `ready_for_head`: `current_stage_id` where `stage.counts_as_ready_for_head = true` (`stage_6` + `stage_7`)
  - `ready_for_meeting`: `current_stage_id = 'stage_7'`
  - Formatted Executive pill: `พร้อมส่ง Head {ready_for_head}/{total} เจ้า · Matched {matched} · Mismatch {mismatch} · รอตรวจ {not_checked}`.

#### 1-Click Clone Next Quarter (`clone_cycle(source_cycle_id, new_name)`)
Atomic PostgreSQL RPC (`admin` or `editor` only):
1. **Validate**: Caller is `admin`/`editor`; `source_cycle_id` exists; `TRIM(new_name)` is non-empty and unique for `workstream_id`.
2. **Smart Name Suggestion (UI)**: Auto-suggests next quarter (`Q4 2026` → `Q1 2027`, `Q1 2027` → `Q2 2027`, `Annual 2026` → `Annual 2027`), editable before submit.
3. **Create Target Cycle**: Inserts new `cycle_definitions` row copying `workstream_id` and `stages`, with `sort_order = prev_max + 1`, `is_active = true`, and marks `source_cycle_id` `is_active = false` (source cycle stays intact and viewable in the cycle selector dropdown).
4. **Clone Entities with Clean Reset**:
   - **Preserved**: `display_name`, `alias_code`, `owner_id`, `visibility`, `sort_order`.
   - **Reset**:
     - `current_stage_id` = first stage (`stages[0].id`, i.e., `stage_1`)
     - `reconciliation_status` = `'not_checked'`
     - `last_checked_at` = `NULL`
     - `checked_by` = `NULL`
     - `variance_note` = `NULL`
     - `due_date` = `NULL`
     - `external_link` = `NULL` *(prevents stale links to last quarter's Excel workbook)*
5. **Return**: `{ new_cycle_id, cloned_entity_count }`. UI navigates directly to the new cycle with confirmation toast.

#### Alias Mask Behavior Across UI, Meeting Mode, Historical Replay & Print PDF

| Surface | Initial Mask State | User Toggleable? | When `maskAliases = true` | When `maskAliases = false` |
|---|---|---|---|---|
| **Interactive UI** (`/weekly`, `/workstreams/partnership-dashboard`) | `workspace_settings.default_mask_aliases` (default `true`) | Yes (1-click toggle) | Renders `alias_code` (`DIST-01`) only in monospace; omits `display_name` from visible DOM and hover tooltips/`title` attributes | Renders `display_name` with muted `alias_code` sub-tag |
| **Meeting Mode** | `true` if `default_mask_aliases = true` OR already masked (never auto-unmasks!) | Yes (slim Meeting dock toggle or `A` key) | Renders `alias_code` only across all cards, tables, and Weekly Diff mentions; hovering NEVER reveals `display_name` | Renders `display_name` + `alias_code` |
| **Historical Snapshot Replay** (`/weekly/[weekKey]`) | Follows active session / workspace default | Yes (both names frozen in `leadership_payload`) | Renders frozen `alias_code` only (no real-name hover leak) | Renders frozen `display_name` + `alias_code` |
| **Print-to-PDF Brief** (`/weekly/[weekKey]/print?view=...&maskAliases=true\|false`) | Inherits current UI state (pre-checked `true` in Export dialog when `default_mask_aliases = true`) | Yes (explicit checkbox before print) | **Server omits `display_name` completely from HTML** — impossible to copy real names from PDF text layer (and print route ALWAYS omits all `team_internal` items & `snapshot_internal_notes`) | Renders `display_name` (`alias_code`) — print route still strips all `team_internal` items & `snapshot_internal_notes` |

---

### 1.4 Two-Tier Executive & Visibility Flow

#### Role & Tier Experience Matrix

| Persona | `role` | `viewer_tier` | `default_view` | Default `/weekly` Landing | Can See `team_internal` & `draft`? | Can Comment & Flag Follow-up? |
|---|---|---|---|---|:---:|:---:|
| **Project Owner** | `admin` | `null` | `operational` | Always `Live` | Yes (hidden in Meeting Mode) | Yes (`leadership_visible` or `team_internal`) |
| **Business Analyst (BA)** | `editor` | `null` | `operational` | Always `Live` | Yes (hidden in Meeting Mode) | Yes (`leadership_visible` or `team_internal`) |
| **Manager** | `viewer` | `manager` | `operational` | **Latest Published Snapshot** (+ 1-click `Live` tab) | **No (RLS denied)** | Yes (`leadership_visible` only) |
| **Head of Procurement** | `viewer` | `head_of_procurement` | `executive` | **Latest Published Snapshot** (+ 1-click `Live` tab) | **No (RLS denied)** | Yes (`leadership_visible` only) |

- Every user can switch between **Executive View** and **Operational View** in 1 click at any time without changing their saved `default_view`.
- **Executive View** focuses on: Weekly Headline, Open Follow-ups banner, 4 Workstream Health Cards (with % progress, routine status badge, and aggregate Partnership cycle readiness), Featured Visual Deliverables (Before/After + screenshots), and Major Blockers (`high`/`critical` or aged blockers) + Decisions Needed.
- **Operational View** reveals full working detail: all milestones, active & carried-over task lists, full issue/blocker log, full Procurement routine checklist + 12-week strip, full Partnership 7-stage distributor matrix, and all week deliverables.

#### Locked Decision #2: Viewer Mid-Week Landing on `/weekly` (Option A — Latest Published Default)
> **LOCKED BY USER**: Option A (`latest_published`) is the locked default behavior. Option B (`live` default for Viewers) is **rejected / removed**.

- When a `viewer` (`Manager` or `Head of Procurement`) opens `/weekly` without an explicit week parameter:
  - If at least one `published` snapshot exists: loads the **most recent `published` snapshot** (e.g., `2026-W50`) with a clear top context bar: `"กำลังแสดงสรุปรอบล่าสุด (2026-W50) · เผยแพร่เมื่อ ..."` and a prominent 1-click button `[ดูความคืบหน้าสดสัปดาห์นี้ (Live)]`.
  - Clicking `[ดูความคืบหน้าสดสัปดาห์นี้ (Live)]` switches cleanly to live current-week data (`leadership_visible` only, RLS-enforced).
  - **Cold-Start Fallback**: If zero `published` snapshots exist yet, automatically falls back to `Live` mode (`leadership_visible` only) with a calm notice `"ยังไม่มีสรุปรอบที่เผยแพร่ — แสดงความคืบหน้าปัจจุบัน"`.
- **Admin / Editor Landing**: `admin` and `editor` ALWAYS default to `Live` on `/weekly` (with quick access to any in-progress `draft`).
- **Draft Non-Disclosure Guard**: If a `viewer` navigates directly to `/weekly/[weekKey]` for a `draft` or non-existent week, the server redirects cleanly to their latest published landing without disclosing whether a draft exists.

#### Comments & Follow-up Flags → Action Items Loop
- Any authenticated user can comment on `target_type IN ('snapshot', 'workstream', 'task', 'issue', 'deliverable')`.
- **Visibility Rule**: `viewer` inserts are hard-forced to `visibility = 'leadership_visible'` and verified against `can_viewer_access_target(target_type, target_id)` (enforced by PostgreSQL RLS `WITH CHECK`). `admin`/`editor` may choose `leadership_visible` or `team_internal` (except when Meeting Mode is ON, where commenting is hidden).
- **Follow-up Flag (`is_followup_flag = true`) — Strict Non-Leakage Security Rule**:
  - **Hard Constraint (`leadership_visible` ONLY)**: Because `action_items` are readable by `viewer` (Manager & Head of Procurement), `is_followup_flag = true` is allowed **ONLY on `visibility = 'leadership_visible'` comments — NEVER on `team_internal` comments**.
  - Enforced at **three layers**: (1) PostgreSQL `CHECK (NOT is_followup_flag OR visibility = 'leadership_visible')` on `comments`, (2) `trg_action_items_lifecycle()` verifying `source_comment_id` points strictly to a `leadership_visible` comment, and (3) UI disabling/hiding the Follow-up Flag toggle whenever an editor selects `visibility = 'team_internal'`.
  - When a user checks `[แท็กเป็นรายการติดตาม (Follow-up Action Item)]` on a `leadership_visible` comment and submits:
    1. Inserts `comments` (`is_followup_flag = true`, `is_resolved = false`).
    2. Atomically creates a linked `action_items` record with `source_comment_id = comment.id`:
       - `title`: optional explicit follow-up summary (defaults to first 140 chars of `comments.body`).
       - `snapshot_id`: target snapshot ID if commenting on a snapshot (otherwise latest published snapshot ID or `NULL`).
       - `workstream_id`: inferred from target workstream/task/issue/deliverable (or `NULL` for general snapshot comments).
       - `source_comment_id`: originating `comments.id` (enables automatic DB trigger sync).
       - `raised_by_label`: `'Head of Procurement'` if `viewer_tier = 'head_of_procurement'`, `'Manager'` if `viewer_tier = 'manager'`, else author's `full_name`.
       - `owner_id`: target workstream's `owner_id` (fallback: workspace `admin`).
       - `due_week`: next ISO week (`current_week + 1`).
       - `status`: `'open'`, `created_by`: `auth.uid()`.
  - **Resolution Loop**: Closing the `action_item` (`status = 'done'`, `resolved_at = now()`) fires database trigger `trg_action_items_sync_comment()` to automatically mark the originating comment `is_resolved = true`, removes it from next week's open Follow-up banner, and preserves a resolved record on `/blockers` and inside that week's comment thread.

#### Locked Decision #1: Invite & Sign-In Operational Flow (Option A — Zero-SMTP Link Copy)
> **LOCKED BY USER**: Option A (**Email + Password + optional TOTP 2FA ONLY**, zero custom SMTP, NO Magic Link / Email OTP, strictly 2 free cloud accounts: Vercel + Supabase) is locked. Option B (Custom SMTP + 6-Digit Email OTP) is **rejected / removed**.

- **Invite Onboarding Flow (`/settings`, `admin` only)**:
  1. Admin enters `email`, `full_name`, `role`, `viewer_tier` (defaults `default_view = 'executive'` for `head_of_procurement`, `'operational'` otherwise).
  2. Protected Route Handler (`/api/admin/users/*`) verifies active `admin`, invokes `supabaseAdmin.auth.admin.generateLink({ type: 'invite', email })` (zero email sent), upserts `public.profiles`, and returns an **anti-prefetch safe** one-time app URL: `https://<app-domain>/auth/accept-invite?token_hash=<hashed_token>&type=invite`.
  3. Modal displays `[คัดลอกลิงก์เชิญชวน]` (shown once, never logged). Admin copies and pastes the link to BA / Manager / Head of Procurement via Microsoft Teams or LINE.
  4. **Anti-Prefetch Guarantee**: `GET /auth/accept-invite` renders a static Thai/English confirmation button (`"ยืนยันการเข้าร่วมและตั้งรหัสผ่าน"`) and performs **zero** token verification on `GET` so Teams/LINE preview bots and Microsoft Defender Safe Links cannot burn the single-use token. Only an explicit human click calls `verifyOtp({ token_hash, type })`, clears query params, and prompts the user to set a password (`>= 12` chars) + optional TOTP 2FA (Microsoft Authenticator / Google Authenticator).
- **Password Reset & Deactivation Flow**:
  - Password reset uses the identical zero-SMTP Admin flow (`generateLink({ type: 'recovery', email })` → copy `/auth/accept-invite?token_hash=...&type=recovery` via Teams/LINE).
  - Deactivating a user sets `profiles.is_active = false` (immediate RLS lockout via `current_user_role()`) and bans refresh tokens in Supabase Auth.
- **Daily Sign-In (`/login`)**: Email + Password (`signInWithPassword`) + optional TOTP 2FA challenge (`aal1 -> aal2`). Zero public sign-up button, zero Magic Link / Email OTP form.

---

## 2. Complete Seed Data Specification

> **Strict Non-Confidentiality Guarantee**: All starter records below contain **zero real company vendor names, zero real distributor names, zero PO numbers, zero financial/baht amounts, and zero personal emails**. Distributor rows use safe placeholder labels (`DIST-01`..`DIST-10`) so the Owner can fill real labels later while keeping `default_mask_aliases = true`.
>
> **Dynamic Week Anchoring**: The seed script (`supabase/seed.sql` / `scripts/seed.ts`) computes `curr_week` (current Bangkok ISO week), `prev_week` (`curr_week - 1`), `prev_week_2` (`curr_week - 2`), and `prev_week_3` (`curr_week - 3`) dynamically at seed runtime so the dashboard is immediately alive on whichever week the Owner deploys. Concrete illustrative labels below assume `curr_week = 2026-W51` and `prev_week = 2026-W50`.

### 2.1 Initial `workspace_settings` (Singleton Row)

| Column | Seed Value | Notes |
|---|---|---|
| `workspace_name` | `'Cadence'` | Editable anytime in `/settings` |
| `weekly_meeting_day` | `5` | `5` = วันศุกร์ (Friday); range `0` (Sun) – `6` (Sat) |
| `default_mask_aliases` | `true` | Safe-by-default masking for Partnership distributors |
| `viewer_default_landing` | `'latest_published'` | Locked per User Decision #2 (Option A — Latest Published default + 1-click Live tab) |

### 2.2 Bootstrap Profile Roles (Configured via `.env` / Bootstrap Script)

| Seed Alias Key | `full_name` | `role` | `viewer_tier` | `default_view` |
|---|---|---|---|---|
| `USER_OWNER` | `'Project Owner'` *(override via env)* | `'admin'` | `null` | `'operational'` |
| `USER_BA` | `'Business Analyst (BA)'` *(optional demo / invited later)* | `'editor'` | `null` | `'operational'` |
| `USER_MANAGER` | `'Manager'` *(invited later via `/settings`)* | `'viewer'` | `'manager'` | `'operational'` |
| `USER_HEAD` | `'Head of Procurement'` *(invited later via `/settings`)* | `'viewer'` | `'head_of_procurement'` | `'executive'` |

*(Note: Production bootstrap creates only the real `admin` account for the Owner; `owner_id` on seeded tasks/workstreams defaults to the Owner until BA is invited and reassigned.)*

### 2.3 Seeded Workstreams (4 Core Dashboards)

| `sort_order` | `slug` | `name` | `status` | `health` | `current_phase` | `progress_percent` | `enabled_modules` | `description` |
|---:|---|---|---|---|---|---:|---|---|
| 1 | `procurement-dashboard` | `Procurement Dashboard` | `active` | `on_track` | `Star Schema & Vendor Dim` | `72` | `{ milestones: true, issues: true, weekly_routine: true, cycle_matrix: false }` | `ติดตามข้อมูลจัดซื้อ SAP PO → SQL รายวัน พร้อมโครงสร้าง Dimension Star Schema และการคลีนชื่อ Vendor ภาษาไทยประจำสัปดาห์ก่อนรอบ Scheduled Refresh` |
| 2 | `partnership-dashboard` | `Partnership Dashboard` | `active` | `at_risk` | `Q4 2026 Rebate Cycle` | `60` | `{ milestones: true, issues: true, weekly_routine: false, cycle_matrix: true }` | `ติดตามความคืบหน้าการตรวจเงื่อนไขและสถานะ Partner Rebate รายไตรมาส/รายปี ครอบคลุม 10+ Distributor ตั้งแต่รับไฟล์ถึงพร้อมเข้า Partner Meeting (ไม่เก็บตัวเลขทางการเงินในระบบนี้)` |
| 3 | `it-asset-data-dashboard` | `IT Asset Data Dashboard` | `maintenance` | `on_track` | `Historical Archive & Maintenance` | `95` | `{ milestones: true, issues: true, weekly_routine: false, cycle_matrix: false }` | `ฐานข้อมูลประวัติการถือครองอุปกรณ์และซอฟต์แวร์ IT ย้อนหลังกว่า 10 ปี เน้นการบำรุงรักษาความถูกต้องของข้อมูลและรองรับการสืบค้น` |
| 4 | `sub-contract-dashboard` | `Sub-contract Dashboard` | `active` | `blocked` | `Data Modeling & Initial Build` | `35` | `{ milestones: true, issues: true, weekly_routine: false, cycle_matrix: false }` | `Dashboard ติดตามงานจัดซื้อจัดจ้างผู้รับเหมาช่วง (Sub-contract) สำหรับโครงการก่อสร้าง อยู่ระหว่างพัฒนาโครงสร้างข้อมูลและหน้าจอหลัก` |

### 2.4 Seeded Milestones

| Workstream | `sort_order` | `title` | `status` | `progress_percent` | `manual_progress` | `target_date` | `visibility` |
|---|---:|---|---|---:|:---:|---|---|
| Procurement | 1 | `วางโครงสร้าง Fact PO และ Star Schema` | `completed` | `100` | `true` | `curr_week - 21d` | `leadership_visible` |
| Procurement | 2 | `จัดทำ Vendor Dimension Table และมาตรฐานชื่อ Vendor ภาษาไทย` | `in_progress` | *auto* | `false` | `curr_week + 14d` | `leadership_visible` |
| Procurement | 3 | `ปรับปรุงหน้า Executive PO Overview และตั้งรอบ Scheduled Refresh` | `planned` | `0` | `false` | `curr_week + 35d` | `leadership_visible` |
| Partnership | 1 | `รวบรวมไฟล์ Excel และยืนยันเงื่อนไขรอบ Q4 2026` | `completed` | `100` | `true` | `curr_week - 14d` | `leadership_visible` |
| Partnership | 2 | `ตรวจทาน Reconciliation ครบทุก Distributor ในรอบ Q4` | `in_progress` | *auto* | `false` | `curr_week + 7d` | `leadership_visible` |
| Partnership | 3 | `นำส่งสรุปให้ Manager และ Head of Procurement ก่อน Partner Meeting` | `planned` | `0` | `false` | `curr_week + 21d` | `leadership_visible` |
| IT Asset | 1 | `รวมฐานข้อมูลประวัติการถือครอง IT Asset ย้อนหลัง 10+ ปี` | `completed` | `100` | `true` | `curr_week - 45d` | `leadership_visible` |
| IT Asset | 2 | `ดูแลความถูกต้องของข้อมูลโอนย้ายและอัปเดตรอบบำรุงรักษา` | `in_progress` | `90` | `true` | `curr_week + 30d` | `leadership_visible` |
| Sub-contract | 1 | `เก็บ Requirement และกำหนด KPI หลักร่วมกับทีมจัดซื้อก่อสร้าง` | `completed` | `100` | `true` | `curr_week - 14d` | `leadership_visible` |
| Sub-contract | 2 | `เชื่อมต่อแหล่งข้อมูลและสร้าง Data Model หลัก` | `in_progress` | *auto* | `false` | `curr_week + 14d` | `leadership_visible` |
| Sub-contract | 3 | `ออกแบบหน้าจอ Dashboard และทำ UAT รอบแรก` | `planned` | `0` | `false` | `curr_week + 35d` | `leadership_visible` |

### 2.5 Seeded Tasks (Demonstrating Active, Done, Carry-Over, `backlog` & `team_internal`)

*(Seed Rule: Every seeded task with `carry_over_count >= 1` MUST also seed `last_carried_week_key = prev_week` so idempotency matches having been carried over by the seeded `prev_week` published snapshot.)*

| Workstream | Milestone # | `title` | `status` | `carry_over_count` | `completed_at` | `visibility` | Notes / Purpose in Seed |
|---|---:|---|---|---:|---|---|---|
| Procurement | 2 | `ออกแบบโครงสร้าง Vendor Dimension Table และ Key Mapping` | `done` | `0` | `curr_week - 2d` | `leadership_visible` | Appears in Live Completed |
| Procurement | 2 | `แยกกลุ่มชื่อ Vendor ภาษาไทยที่สะกดต่างกัน (บจก./หจก.) รอบนำร่อง` | `done` | `0` | `curr_week - 1d` | `leadership_visible` | Appears in Live Completed |
| Procurement | 2 | `ปรับหน้า PO Summary ตาม Category ให้รองรับ Drill-down รายเดือน` | `in_progress` | `1` | `null` | `leadership_visible` | Shows `ค้างมา 1 สัปดาห์` |
| Procurement | 2 | `ตรวจสอบความครบถ้วนของ Mapping Group สำหรับ Category ใหม่` | `todo` | `0` | `null` | `leadership_visible` | Committed current week |
| Procurement | 2 | `รีแฟกเตอร์ SQL View เพื่อลดเวลารันก่อนรอบ Refresh ช่วงเช้า` | `in_progress` | `0` | `null` | `team_internal` | Tests RLS hiding from Viewer & Meeting Mode |
| Procurement | 3 | `เพิ่มหน้าวิเคราะห์ Lead Time ของ PR-to-PO (เฟสถัดไป)` | `backlog` | `0` | `null` | `leadership_visible` | **Backlog example** — excluded from Diff & carry-over |
| Partnership | 2 | `อัปเดตเทมเพลตเช็กเงื่อนไข Rebate รอบ Q4 2026` | `done` | `0` | `curr_week - 3d` | `leadership_visible` | Appears in Live Completed |
| Partnership | 2 | `ติดตามไฟล์สรุปเพิ่มเติมจากกลุ่ม Distributor ที่ยังส่งไม่ครบ` | `in_progress` | `1` | `null` | `leadership_visible` | Shows `ค้างมา 1 สัปดาห์` |
| Partnership | 2 | `ตรวจสอบสาเหตุ Mismatch สำหรับ DIST-03 และ DIST-06` | `blocked` | `2` | `null` | `leadership_visible` | Shows `ค้างมา 2 สัปดาห์` + blocked badge |
| Partnership | 3 | `เตรียมสรุปประเด็นก่อนนัดทบทวนกับ Manager` | `todo` | `0` | `null` | `team_internal` | Internal team prep |
| Partnership | 3 | `ออกแบบมุมมองเปรียบเทียบสถานะรายไตรมาส (Annual Summary)` | `backlog` | `0` | `null` | `leadership_visible` | **Backlog example** — never carries over |
| IT Asset | 2 | `ตรวจสอบความครบถ้วนของรหัส Asset ที่โอนย้ายแผนกประจำเดือน` | `done` | `0` | `curr_week - 2d` | `leadership_visible` | Maintenance completed item |
| IT Asset | 2 | `อัปเดตเอกสาร Data Dictionary สำหรับคอลัมน์สถานะอุปกรณ์` | `todo` | `0` | `null` | `leadership_visible` | Active task in `maintenance` workstream (carries over!) |
| IT Asset | 2 | `ปรับปรุงหน้าค้นหาประวัติ Software License รายบุคคล` | `backlog` | `0` | `null` | `leadership_visible` | **Backlog example** |
| Sub-contract | 1 | `สรุปรายการ KPI และโครงหน้า Overview ร่วมกับผู้ใช้งาน` | `done` | `0` | `curr_week - 4d` | `leadership_visible` | Appears in Live Completed |
| Sub-contract | 2 | `จัดทำ Mapping โครงสร้างโครงการและหมวดงานผู้รับเหมาช่วง` | `in_progress` | `1` | `null` | `leadership_visible` | Shows `ค้างมา 1 สัปดาห์` |
| Sub-contract | 2 | `ดึงข้อมูลสัญญาและสถานะความคืบหน้าจากฐานข้อมูลกลาง` | `blocked` | `1` | `null` | `leadership_visible` | Blocked by IT dependency |
| Sub-contract | 3 | `เพิ่มมุมมองติดตาม SLA การอนุมัติใบสั่งจ้าง (เฟส 2)` | `backlog` | `0` | `null` | `leadership_visible` | **Backlog example** |

### 2.6 Seeded Issues & Blockers

*(Seed Rule: Every seeded issue with `carry_over_count >= 1` MUST also seed `last_carried_week_key = prev_week`.)*

| Workstream | `title` | `category` | `severity` | `waiting_on` | `status` | `opened_at` | `carry_over_count` | `visibility` |
|---|---|---|---|---|---|---|---:|---|
| Procurement | `พบชื่อ Vendor ใหม่จาก SAP มีรูปแบบเว้นวรรคและคำนำหน้าไม่ตรงมาตรฐาน` | `data_quality` | `medium` | `Internal` | `in_progress` | `now() - 4d` | `0` | `leadership_visible` |
| Partnership | `DIST-03 มีรายการ PO ช่วงปลายเดือนไม่ตรงกับไฟล์ฝั่ง Distributor` | `data_quality` | `high` | `Distributor` | `open` | `now() - 6d` | `1` | `leadership_visible` |
| Partnership | `รอยืนยันเงื่อนไขโปรโมชันเสริมรอบ Q4 สำหรับ DIST-06` | `dependency` | `high` | `Procurement User` | `open` | `now() - 3d` | `0` | `leadership_visible` |
| Sub-contract | `รอทีม IT เปิดสิทธิ์ Read-only เข้าถึง View ข้อมูลโครงการก่อสร้าง` | `dependency` | `critical` | `IT` | `open` | `now() - 5d` | `1` | `leadership_visible` |

*(IT Asset intentionally starts with 0 open issues to showcase the calm healthy empty state.)*

### 2.7 Procurement Weekly Routine Template & Seeded Runs

#### Template (`routine_templates`)
- `workstream_id`: `procurement-dashboard`
- `name`: `'คลีนชื่อ Vendor ภาษาไทยก่อน Scheduled Refresh'`
- `is_active`: `true`
- `steps` (JSONB):
  1. `{ "id": "proc_step_1", "order": 1, "title": "ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์", "is_required": true }`
  2. `{ "id": "proc_step_2", "order": 2, "title": "ตรวจสอบและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน / คำนำหน้าซ้ำ (บจก./หจก.)", "is_required": true }`
  3. `{ "id": "proc_step_3", "order": 3, "title": "อัปเดตตาราง Vendor Dimension Mapping บน SQL", "is_required": true }`
  4. `{ "id": "proc_step_4", "order": 4, "title": "ตรวจสอบผล Scheduled Refresh บน Power BI", "is_required": true }`
  5. `{ "id": "proc_step_5", "order": 5, "title": "สุ่มตรวจความครบถ้วนหน้า Dashboard ก่อนปิดรอบสัปดาห์", "is_required": true }`

#### Starter Historical & Live Runs (`routine_runs`)

| `week_key` | `status` | Steps Checked | `notes` | `visibility` |
|---|---|---:|---|---|
| `prev_week_3` (`W48`) | `completed` | 5 / 5 | `คลีนชื่อ Vendor ใหม่ 2 รายการและรัน Refresh เรียบร้อยตรงเวลา` | `leadership_visible` |
| `prev_week_2` (`W49`) | `completed_with_issues` | 5 / 5 | `พบ Vendor ภาษาไทยสะกดต่างกัน 3 รายการ และรอบ Refresh เช้าช้ากว่าปกติ — แก้ Mapping และตรวจสอบซ้ำแล้ว` | `leadership_visible` |
| `prev_week` (`W50`) | `completed` | 5 / 5 | `อัปเดต Vendor Dim Mapping ครบถ้วน ไม่มีประเด็นติดขัด` | `leadership_visible` |
| `curr_week` (`W51`) | `pending` | 2 / 5 | `ดึงรายการ Vendor ใหม่และคัดแยกชื่อซ้ำแล้ว รออัปเดตลงตาราง SQL` | `leadership_visible` |

### 2.8 Partnership Periodic Cycle (`Q4 2026`) & 10 Anonymized Starter Distributors

- `cycle_definitions`: `workstream_id = partnership-dashboard`, `name = 'Q4 2026'`, `is_active = true`, `sort_order = 1`, `stages = [stage_1 .. stage_7]` (exact schema from §1.3).
- `cycle_entities` (10 starter rows; `visibility = 'leadership_visible'`; **zero real distributor names, zero baht figures**):

| `sort_order` | `alias_code` | `display_name` *(User replaces later)* | `current_stage_id` | `reconciliation_status` | `variance_note` *(Qualitative Only)* |
|---:|---|---|---|---|---|
| 1 | `DIST-01` | `Distributor 01 (ระบุชื่อภายหลัง)` | `stage_7` | `matched` | `ตรวจสอบเงื่อนไขและเทียบข้อมูลครบถ้วน ตรงกัน` |
| 2 | `DIST-02` | `Distributor 02 (ระบุชื่อภายหลัง)` | `stage_6` | `matched` | `ผ่านการตรวจทานจาก Manager แล้ว ส่งต่อ Head` |
| 3 | `DIST-03` | `Distributor 03 (ระบุชื่อภายหลัง)` | `stage_3` | `mismatch` | `PO ปลายเดือนยังไม่เข้า SAP — รอเทียบกับไฟล์ยืนยันจาก Distributor` |
| 4 | `DIST-04` | `Distributor 04 (ระบุชื่อภายหลัง)` | `stage_6` | `matched` | `ข้อมูลครบถ้วนและตรงกัน พร้อมนำส่ง Head` |
| 5 | `DIST-05` | `Distributor 05 (ระบุชื่อภายหลัง)` | `stage_5` | `matched` | `ตรวจทานเรียบร้อย อยู่ระหว่างรอ Manager พิจารณา` |
| 6 | `DIST-06` | `Distributor 06 (ระบุชื่อภายหลัง)` | `stage_3` | `mismatch` | `เงื่อนไขโปรโมชันเสริมไม่ตรงรอบบิล — รอทีมจัดซื้อยืนยันเกณฑ์` |
| 7 | `DIST-07` | `Distributor 07 (ระบุชื่อภายหลัง)` | `stage_4` | `matched` | `เทียบข้อมูลตรงกัน เตรียมจัดชุดส่ง Manager` |
| 8 | `DIST-08` | `Distributor 08 (ระบุชื่อภายหลัง)` | `stage_2` | `not_checked` | `ได้รับไฟล์ Excel ต้นฉบับแล้ว อยู่ระหว่างจัดคิวตรวจ` |
| 9 | `DIST-09` | `Distributor 09 (ระบุชื่อภายหลัง)` | `stage_1` | `not_checked` | `ส่งอีเมลติดตามไฟล์รอบที่ 2 แล้ว` |
| 10 | `DIST-10` | `Distributor 10 (ระบุชื่อภายหลัง)` | `stage_1` | `not_checked` | `รอสรุปปิดยอดปลายไตรมาสจากฝั่งคู่ค้า` |

*(Seeded Aggregate Readiness: `10 เจ้า · พร้อมส่ง Head 3/10 · Matched 5 · Mismatch 2 · รอตรวจ 3`)*

### 2.9 Starter Published Snapshot (`prev_week`), Action Items & Deliverables Policy

- **1 Starter Published Snapshot (`prev_week`, e.g., `2026-W50`)**:
  - `status`: `'published'`
  - `headline`: `'Procurement ขึ้นโครงสร้าง Fact PO ครบถ้วน; Partnership เริ่มรอบ Q4 ครบ 10 Distributor; Sub-contract ปิดเก็บ Requirement แล้ว'`
  - `leadership_payload`: Valid v1 JSONB reflecting `prev_week` baseline across all 4 workstreams (including `DIST-01`..`DIST-10` with both `display_name` & `alias_code`, `W50` Procurement routine `completed`, and empty `deliverables: []`).
  - Matching `snapshot_internal_notes` row: `notes = 'หมายเหตุภายในตัวอย่าง (W50): เตรียมไฟล์เทียบเงื่อนไข DIST-03 และติดตามสิทธิ์ SQL กับทีม IT ในสัปดาห์ถัดไป'`, `internal_payload = { ... }`. *(Immediately enables testing that `viewer` cannot see internal notes!)*
- **2 Starter Open `action_items`** (linked to `prev_week` snapshot, `due_week = curr_week`, `status = 'open'`):
  1. `ยืนยันรอบนำส่งสรุป Partnership Q4 สำหรับกลุ่ม Distributor ที่พร้อมแล้วให้ Head of Procurement` — `raised_by_label: 'Head of Procurement'`, `workstream: partnership-dashboard`.
  2. `ติดตามคำขอเปิดสิทธิ์ Read-only ฐานข้อมูลโครงการก่อสร้างกับทีม IT ให้เสร็จภายในสัปดาห์นี้` — `raised_by_label: 'Manager'`, `workstream: sub-contract-dashboard`.
- **Deliverables Policy in Seed**: Seed **0 binary screenshots** (zero dead image paths or fake external links). The Deliverables Gallery opens with a crisp onboarding prompt showing `Ctrl+V` paste and Drag-and-Drop Quick Blur upload so the team immediately uploads their first real redacted screenshot.
- **Idempotency & Day-1 Checklist**:
  - Seed script guards every insert by unique key (`workstreams.slug`, `weekly_snapshots.week_key`, `routine_runs(template_id, week_key)`, `cycle_definitions(workstream_id, name)`), so re-running never duplicates rows or overwrites user edits.
  - Owner's 5-minute Day-1 setup: (1) Replace `DIST-01`..`DIST-10` `display_name` with real names (or keep masked), (2) Paste real Power BI / SharePoint links into each workstream's `primary_link`, (3) Verify `weekly_meeting_day` in `/settings`, (4) Invite BA, Manager, and Head of Procurement.

---

## 3. Thai + English Microcopy & Terminology Glossary

> **Style Principles**: Calm, concise, boardroom-ready Thai prose paired with natural English operational nouns (`Workstream`, `Milestone`, `Blocker`, `Backlog`, `Reconciliation`, `Weekly Snapshot`, `Meeting Mode`, `Executive View`, `Operational View`, `Alias`). **Zero emojis anywhere** — icons are specified strictly as Lucide 1.5px icon names.

### 3.1 Primary Navigation & Page Titles

| Route | Nav Label | Page Title / Subtitle | Lucide Icon |
|---|---|---|---|
| `/weekly` | `สรุปรายสัปดาห์` | `Weekly Review · สรุปความคืบหน้ารายสัปดาห์` | `CalendarRange` |
| `/workstreams` | `โปรเจกต์งาน` | `Workstreams · ภาพรวมโปรเจกต์ทั้งหมด` | `Layers` |
| `/deliverables` | `คลังภาพชิ้นงาน` | `Deliverables · หลักฐานและภาพหน้าจอความคืบหน้า` | `Images` |
| `/blockers` | `ประเด็นติดขัด & ติดตาม` | `Blockers & Action Items · ปัญหาติดขัดและรายการติดตาม` | `AlertTriangle` |
| `/settings` | `ตั้งค่า & ทีมงาน` | `Settings & Team · จัดการสิทธิ์และการตั้งค่าระบบ` | `Settings` |

### 3.2 View Modes, Controls & Role/Visibility Labels

| Key / Control | Exact UI Label | Tooltip / Helper Text | Lucide Icon |
|---|---|---|---|
| `executive` view | `Executive View` | `มุมมองผู้บริหาร — ภาพรวม สถานะ ภาพชิ้นงาน และประเด็นสำคัญ` | `PanelTop` |
| `operational` view | `Operational View` | `มุมมองปฏิบัติการ — งานย่อย งานค้าง Routine และ Cycle Matrix ครบถ้วน` | `ListChecks` |
| Meeting Mode ON/OFF | `Meeting Mode` / `ออกจาก Meeting Mode` | `โหมดนำเสนอประชุม — ซ่อนโน้ตภายในและปุ่มแก้ไขทั้งหมดอัตโนมัติ (คีย์ลัด M / Esc)` | `Presentation` |
| Mask Aliases ON | `ซ่อนชื่อ (Alias)` | `แสดงเฉพาะรหัส Alias เช่น DIST-01 เพื่อความปลอดภัยขณะนำเสนอ (คีย์ลัด A)` | `EyeOff` |
| Mask Aliases OFF | `แสดงชื่อจริง` | `แสดงชื่อ Distributor พร้อมรหัส Alias กำกับ` | `Eye` |
| Export PDF | `ส่งออก PDF` | `สร้างเอกสาร Weekly Brief (A4 แนวนอน) สำหรับส่งต่อทาง Teams/อีเมล` | `FileDown` |
| Live selector chip | `Live · สัปดาห์นี้` | `ข้อมูลปัจจุบันของสัปดาห์ที่กำลังทำงานอยู่` | `Radio` |
| `visibility = team_internal` | Badge: `Internal` / Form: `ภายในทีม` | `เห็นเฉพาะ Owner และ BA — ซ่อนจาก Viewer, Meeting Mode และ Print PDF` | `Lock` |
| `visibility = leadership_visible` | Badge: `Leadership` / Form: `ผู้บริหารเห็นได้` | `แสดงในมุมมอง Manager, Head of Procurement และเอกสารสรุป` | `Users` |
| `role = admin` | `Admin (Owner)` | `สิทธิ์เต็ม + จัดการทีมงานและตั้งค่าระบบ` | `ShieldCheck` |
| `role = editor` | `Editor (ทีมงาน / BA)` | `แก้ไขข้อมูลงานและเผยแพร่สรุปรายสัปดาห์ได้` | `PenLine` |
| `viewer_tier = manager` | `Manager` | `ดูข้อมูลได้ทุกมุมมอง + คอมเมนต์และแท็กรายการติดตาม (ค่าเริ่มต้น: Operational)` | `UserCheck` |
| `viewer_tier = head_of_procurement` | `Head of Procurement` | `ดูสรุปผู้บริหาร + คอมเมนต์และแท็กรายการติดตาม (ค่าเริ่มต้น: Executive)` | `Briefcase` |

### 3.3 Canonical Status & Semantic Badge Glossary

*(Aligned 1:1 with `2026-12-21-editorial-design-system.md` §3.3–3.4.)*

| Domain | Enum Value | Exact Display Label | Semantic Tone |
|---|---|---|---|
| **Workstream Status** | `active` | `Active` | Accent Slate (`#1E3A5F` on `#EEF2F6`) |
| | `maintenance` | `Maintenance` | Neutral Stone |
| | `archived` | `Archived` | Muted Stone (`Archive` icon) |
| **Workstream Health** | `on_track` | `ปกติ · On Track` | Botanical Green |
| | `at_risk` | `เฝ้าระวัง · At Risk` | Ochre Amber |
| | `blocked` | `ติดขัด · Blocked` | Brick Red |
| **Milestone Status** | `planned` | `วางแผนไว้` | Muted Stone |
| | `in_progress` | `กำลังทำ` | Ochre Amber |
| | `completed` | `เสร็จแล้ว` | Botanical Green |
| **Task Status** | `backlog` | `Backlog` | Muted Stone (hollow dashed dot) |
| | `todo` | `รอดำเนินการ` | Neutral Stone |
| | `in_progress` | `กำลังทำ` | Ochre Amber |
| | `blocked` | `ติดปัญหา` | Brick Red |
| | `done` | `เสร็จแล้ว` | Botanical Green (`Check` icon) |
| **Issue Category** | `bug` | `ข้อผิดพลาดระบบ (Bug)` | Neutral Stone |
| | `data_quality` | `คุณภาพข้อมูล` | Neutral Stone |
| | `dependency` | `รอหน่วยงานอื่น` | Neutral Stone |
| | `scope_change` | `ปรับขอบเขตงาน` | Neutral Stone |
| **Issue Severity** | `low` | `Low` | Neutral Stone |
| | `medium` | `Medium` | Accent Slate (`#1E3A5F` on `#EEF2F6`) |
| | `high` | `High` | Ochre Amber |
| | `critical` | `Critical` | Brick Red |
| **Issue Status** | `open` | `เปิดอยู่` | Brick Red |
| | `in_progress` | `กำลังแก้` | Ochre Amber |
| | `resolved` | `แก้ไขแล้ว` | Botanical Green (`Check` icon) |
| **Routine Run Status** | `pending` | `ยังไม่ทำ` | Neutral Stone (dashed border) |
| | `completed` | `เรียบร้อย` | Botanical Green (`Check` icon) |
| | `completed_with_issues` | `เสร็จ (มีประเด็น)` | Ochre Amber (`AlertCircle` icon) |
| | `skipped` | `ข้ามรอบ` | Muted Stone (`Minus` icon) |
| **Cycle Reconciliation** | `not_checked` | `รอตรวจ` | Neutral Stone |
| | `matched` | `Matched` | Botanical Green |
| | `mismatch` | `Mismatch` | Brick Red |
| **Snapshot Status** | `draft` | `Draft (ยังไม่เผยแพร่)` | Ochre Amber (`FileEdit` icon) |
| | `published` | `Published` | Botanical Green (`CheckCircle2` icon) |
| **Action Item Status** | `open` | `รอติดตาม` | Ochre Amber |
| | `done` | `ดำเนินการแล้ว` | Botanical Green |

#### Dynamic Metric Formatting Patterns (`tabular-nums`)
- **Carry-over count (`>= 1`)**:
  - Compact pill: `ค้าง {n}W` (`1W` = Neutral Stone, `2W` = Ochre Amber, `>= 3W` = Brick Red)
  - Full Thai prose / tooltip: `ค้างมา {n} สัปดาห์`
- **Issue open age**: `เปิดวันนี้` (`0`) | `ค้าง {n} วัน` (`0–2 วัน` = Neutral Stone, `3–6 วัน` = Ochre Amber, `>= 7 วัน` = Brick Red)
- **Waiting on chip**: `รอ: {waiting_on}` (e.g., `รอ: IT`, `รอ: Distributor`, `รอ: Procurement User`, `รอ: Internal`)
- **ISO week range**: `2026-W51 · 14–20 ธ.ค. 2026`
- **Partnership aggregate readiness**: `พร้อมส่ง Head {ready}/{total} เจ้า · Matched {matched} · Mismatch {mismatch} · รอตรวจ {not_checked}`

### 3.4 Key Actions, Buttons & Confirmation Dialogs

| Action | Button Label | Confirmation / Modal Copy |
|---|---|---|
| Prepare Draft | `เตรียมสรุปรอบสัปดาห์` | เลือกสัปดาห์ที่ต้องการสรุป (`สัปดาห์นี้ {curr_week}` หรือ `สัปดาห์ก่อนที่ยังไม่ได้ปิดรอบ {prev_week}`) |
| Refresh Draft | `อัปเดตข้อมูลล่าสุดเข้า Draft` | ดึงความคืบหน้าล่าสุดโดยไม่ลบข้อความ Headline และโน้ตที่พิมพ์ไว้ |
| Publish & Close Week | `เผยแพร่และปิดรอบสัปดาห์` | **หัวข้อ**: `ยืนยันเผยแพร่สรุป {week_key}`<br>**เนื้อหา**: `ปิดงาน {done} รายการ · ยกยอดงานค้าง {carry} รายการ (+1 สัปดาห์) · ปัญหาเปิดอยู่ {issues} รายการ · เมื่อเผยแพร่แล้วข้อมูลสรุปจะถูกบันทึกถาวรสำหรับดูย้อนหลัง และเปิดให้ Manager และ Head of Procurement เข้าดูได้ทันที` |
| Edit Published Notes | `แก้ไขหมายเหตุหลังเผยแพร่` | `แก้ไขได้เฉพาะหัวข้อสรุป (Headline) ภาพแนะนำ และโน้ตภายในทีม โดยข้อมูลสถิติและรายการงานที่บันทึกไว้จะคงเดิมและไม่นับค้างซ้ำ` |
| Clone Next Quarter | `เริ่มรอบไตรมาสถัดไป` | `คัดลอกรายชื่อ Distributor ทั้ง {n} รายการ พร้อมรหัส Alias ไปยังรอบ "{next_name}" โดยรีเซ็ตทุกแถวเป็นขั้นที่ 1 (รอไฟล์ Excel) และสถานะรอตรวจ` |
| Quick Blur Uploader | `อัปโหลดภาพชิ้นงาน` / `วางภาพ (Ctrl+V)` / `เบลอบางส่วน` / `ปิดทึบ` / `ล้างกรอบ` / `บันทึกภาพที่เซ็นเซอร์แล้ว` | `ระบบจะเซ็นเซอร์และบีบอัดภาพบนเครื่องของคุณก่อนส่งขึ้นคลาวด์เสมอ ภาพต้นฉบับที่ยังไม่เซ็นเซอร์จะไม่ถูกอัปโหลด` |
| Follow-up Comment Flag | `แท็กเป็นรายการติดตาม (Action Item)` | `สร้างรายการติดตามอัตโนมัติและแสดงในแบนเนอร์สัปดาห์ถัดไปจนกว่าทีมจะปิดรายการ` |
| Invite Member (Zero-SMTP) | `สร้างลิงก์เชิญสมาชิกใหม่` / `คัดลอกลิงก์เชิญชวน` | `คัดลอกลิงก์ใช้ครั้งเดียวนี้ส่งให้สมาชิกผ่าน Teams หรือ LINE (ปลอดภัยจากตัวพรีวิวลิงก์ — ลิงก์จะไม่แสดงซ้ำหลังปิดหน้าต่าง)` |
| Reset Password (Zero-SMTP) | `สร้างลิงก์รีเซ็ตรหัสผ่าน` / `คัดลอกลิงก์รีเซ็ต` | `ส่งลิงก์ใช้ครั้งเดียวนี้ให้สมาชิกทาง Teams หรือ LINE เพื่อตั้งรหัสผ่านใหม่ (อย่างน้อย 12 ตัวอักษร)` |

### 3.5 Empty States & Operational System Notices

| Scenario | Exact Copy |
|---|---|
| No published snapshots yet (Viewer fallback) | `ยังไม่มีสรุปรอบสัปดาห์ที่เผยแพร่ — กำลังแสดงข้อมูลความคืบหน้าปัจจุบัน (Live)` |
| Viewer landing on Latest Published (Locked Default) | `กำลังดูสรุปรอบล่าสุด ({week_key}) · เผยแพร่เมื่อ {date}` + `[ดูความคืบหน้าสดสัปดาห์นี้ (Live)]` |
| Viewer viewing Live tab mid-week (after clicking Live) | `กำลังดูข้อมูลสดสัปดาห์ {week_key} (ยังไม่ปิดรอบสรุป)` + `[กลับไปดูสรุปรอบล่าสุด {prev_week}]` |
| No open follow-up Action Items | *(Banner hidden cleanly to keep page calm; on `/blockers`: `ไม่มีรายการติดตามค้างอยู่จากสัปดาห์ก่อน`)* |
| No open blockers in a workstream | `ไม่มีปัญหาติดขัดเปิดอยู่ในขณะนี้` |
| No deliverables uploaded yet | `ยังไม่มีภาพชิ้นงานในสัปดาห์นี้ — ลากไฟล์มาวาง หรือกด Ctrl+V เพื่อวางภาพหน้าจอและเบลอข้อมูลสำคัญก่อนอัปโหลด` |
| Empty Backlog tab/section | `ยังไม่มีรายการใน Backlog — เพิ่มแผนงานระยะถัดไปไว้ที่นี่โดยไม่ถูกนับเป็นงานค้างประจำสัปดาห์` |
| Meeting Mode active on Draft | `โหมดนำเสนอ (ฉบับร่าง) · ซ่อนโน้ตภายในทีมและปุ่มแก้ไขทั้งหมดแล้ว` |
| Missing/deleted image in historical replay | `ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว` |
| Supabase 7-day inactivity pause (Owner Runbook/Error) | `ฐานข้อมูลอยู่ระหว่างพักการใช้งานชั่วคราว (Free Tier 7 วัน) — กรุณาให้ Owner กด Resume Project ในหน้า Supabase Dashboard (ใช้เวลา ~1 นาที)` |

### 3.6 Print-to-PDF Weekly Brief Headings (`/weekly/[weekKey]/print`)

| Print Element | Exact Label |
|---|---|
| Document Header Left | `{workspace_name} · Weekly Executive Brief` *(Executive)* / `{workspace_name} · Weekly Operational Brief` *(Operational)* |
| Document Header Right | `{week_key} ({week_range_thai})` |
| Confidentiality Tag | `เอกสารภายใน — ห้ามเผยแพร่ภายนอก · Internal Use Only` |
| Alias Mask Indicator (when ON) | `โหมดปกปิดชื่อคู่ค้า (Alias Masked)` |
| Section 1 | `สรุปสาระสำคัญประจำสัปดาห์ (Weekly Headline)` |
| Section 2 | `รายการติดตามจากสัปดาห์ก่อน (Open Follow-up Action Items)` |
| Section 3 | `ภาพรวมความคืบหน้าทุกโปรเจกต์ (Workstreams Health)` |
| Section 4 | `ชิ้นงานและภาพความคืบหน้า (Visual Deliverables)` |
| Section 5 | `สรุปความเคลื่อนไหวประจำสัปดาห์ (Weekly Diff: เสร็จแล้ว / ค้างต่อ / ติดขัด)` |
| Section 6 *(Operational / Partnership)* | `สถานะรอบ Partner Rebate (Cycle Matrix — Non-Financial)` |
| Section 7 *(Operational / Procurement)* | `บันทึกงานประจำสัปดาห์ (Weekly Routine Log)` |
| Footer | `สร้างเอกสารเมื่อ {exported_at_bkk} · ข้อมูลจาก {snapshot_status_label}` |

---

## 4. Phase 2 Parallel Swarm Build Work-Breakdown Plan (Post-Approval)

> **Pre-Condition**: Execution starts ONLY after user approves the finalized Master Design Spec (`2026-12-21-weekly-work-tracker-design.md`). Both architecture decisions are now locked: **Auth Option A** (Email+Password + optional TOTP 2FA + Zero-SMTP anti-prefetch invite link copy) and **Viewer Landing Option A** (Latest Published default + 1-click Live tab).

### 4.1 Windows OneDrive & `node_modules` Hygiene Recommendation

Because the current specification workspace lives inside OneDrive (`d:\OneDrive - Benchachinda Group\follow up by week task`), running `npm install` and `next build` directly inside an OneDrive-synced folder on Windows causes three well-known failures:
1. OneDrive background sync locks files inside `node_modules/` and `.next/`, causing sporadic `EBUSY` / `EPERM` crashes during package install, dev hot-reload, and builds.
2. Syncing 30,000+ tiny files in `node_modules/` saturates OneDrive CPU/bandwidth and slows down Windows File Explorer.
3. `.env.local` secrets risk syncing into corporate OneDrive cloud storage unintentionally.

**Recommended Setup for Phase 2**:
- **Option 1 (Strongly Recommended)**: Initialize the live Git + Next.js working copy in a **non-OneDrive local path** (e.g., `D:\dev\cadence` or `C:\dev\cadence`), push code to the Owner's private GitHub repository (which connects directly to Vercel Free Tier), and mirror `docs/superpowers/specs/` into the OneDrive folder only for clean document backup. `.env.local` never touches OneDrive.
- **Option 2 (If Owner requires code inside OneDrive)**: Exclude `node_modules/` and `.next/` from OneDrive sync via OneDrive folder policy or configure Next.js `distDir` outside OneDrive, keep `.env.local` in `.gitignore` + local-only, and expect slower Windows I/O during installs.

### 4.2 Wave Execution Dependency DAG

```mermaid
flowchart TD
    W0["Wave 0: Foundation Gate (spec-architect) - Next.js scaffold, Supabase SQL schema/RLS/RPCs, generated DB types, security headers"]
    W1A["Wave 1A (spec-architect): Auth, Admin Invite API, Signed URLs, Snapshot & Cycle Server Actions, RLS SQL tests"]
    W1B["Wave 1B (ui-designer): Editorial tokens, fonts, UI primitives, App Shell & Meeting Mode context, Quick Blur Canvas & Before/After"]
    W1C["Wave 1C (domain-planner): Seed SQL, Admin bootstrap script, ISO-week/glossary/weekly-diff helpers, Zod schemas"]
    W2A["Wave 2A (ui-designer): Weekly Review, Print-to-PDF route, Deliverables Gallery"]
    W2B["Wave 2B (domain-planner): Workstreams, Milestones/Tasks/Backlog, Issues, Routine Log, Cycle Matrix, Blockers & Comments"]
    W2C["Wave 2C (spec-architect): Login/Auth pages, Settings & Team console, JSON export, Deployment & 7-day Resume Runbook"]
    W3["Wave 3 (qa-verifier): Full RLS/Privacy audit, Domain invariant tests, Meeting Mode/PDF Alias check, Typecheck & Build sign-off"]

    W0 --> W1A
    W0 --> W1B
    W0 --> W1C
    W1A --> W2A
    W1B --> W2A
    W1C --> W2A
    W1A --> W2B
    W1B --> W2B
    W1C --> W2B
    W1A --> W2C
    W1B --> W2C
    W2A --> W3
    W2B --> W3
    W2C --> W3
```

### 4.3 Conflict-Free File-Ownership Map

Every directory/file in Phase 2 has **exactly one authoring owner** so parallel agents never touch the same file:

| Agent | Exclusive File / Directory Ownership | Key Deliverables |
|---|---|---|
| **`@spec-architect`** | `next.config.ts`, `src/middleware.ts`, `src/app/robots.ts`, `src/app/page.tsx`, `supabase/migrations/*`, `supabase/tests/*`, `src/types/database.ts`, `src/lib/supabase/*`, `src/lib/actions/*`, `src/app/api/admin/*`, `src/app/api/deliverables/signed-urls/*`, `src/app/login/*`, `src/app/auth/*`, `src/app/(app)/settings/*`, `docs/deployment-runbook.md` | Schema/RLS/RPC migrations, security headers, root auth/role redirect (`src/app/page.tsx`), Auth Option A (Email+Password+TOTP + Zero-SMTP anti-prefetch invite/reset link copy), Admin user & JSON backup APIs (`/api/admin/*`), 15-min Signed URL API, atomic Server Actions, Settings & JSON backup UI, Vercel + Supabase 7-day resume runbook |
| **`@ui-designer`** | `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/app/globals.css`, `src/components/ui/*`, `src/components/layout/*`, `src/components/deliverables/*`, `src/components/weekly/*`, `src/app/(app)/weekly/*`, `src/app/(app)/deliverables/*` | Editorial Warm Alabaster theme, `IBM Plex Sans Thai` typography, root & authenticated app shell layouts, base primitives, Meeting Mode shell + keyboard nav, Quick Blur HTML5 Canvas + WebP compressor + Before/After slider, Weekly Review (Executive/Operational), Print-to-PDF A4 Landscape route, Deliverables Gallery |
| **`@domain-planner`** | `supabase/seed.sql`, `scripts/bootstrap-admin.ts`, `src/lib/domain/*`, `src/lib/validation/*`, `src/components/workstreams/*`, `src/components/routines/*`, `src/components/cycles/*`, `src/components/blockers/*`, `src/components/comments/*`, `src/app/(app)/workstreams/*`, `src/app/(app)/blockers/*` | Idempotent seed & bootstrap scripts, Bangkok ISO-week & carry-over/diff/cycle helpers, Thai+English glossary constants, Zod schemas, Workstreams CRUD & Detail tabs (Milestones/Tasks/Backlog, Issues, Procurement Weekly Routine + 12-week strip, Partnership 7-stage Cycle Matrix + Clone + Alias Mask), Blockers & Action Items hub, Comments + Follow-up Flag |
| **`@qa-verifier`** | **Strictly READ-ONLY** (writes zero product files; posts structured bug reports to owners) | RLS matrix verification (`viewer` vs `editor` vs `admin`, `team_internal`, `draft`, `snapshot_internal_notes`, private storage signed URLs), Delta capture & carry-over unit/integration verification, Meeting Mode Draft privacy veil check, Print PDF Alias Mask text-layer check, Anti-AI craft & Thai legibility check, `tsc` / `lint` / `next build` gate |

---

## 5. Cross-Spec Traceability Checklist

- [x] Zero financial/baht columns, notes, or seed values anywhere.
- [x] Weekly Check-in supports current OR previous unpublished ISO week, delta capture (never dropping post-publish weekend work), carry-over strictly scoped to `todo | in_progress | blocked` tasks and `open | in_progress` issues in `active` & `maintenance` workstreams (never `backlog` or `archived`), idempotent `last_carried_week_key`, and immutable post-publish editorial edits (`status` stays `'published'`).
- [x] Meeting Mode hard-hides `team_internal` and `snapshot_internal_notes` even during `draft` previews by `admin`/`editor`.
- [x] Procurement Weekly Routine auto-creates from active template, preserves historical `step_states` when templates change, and escalates `completed_with_issues` to Weekly Diff.
- [x] Partnership Periodic Cycle covers 7 stages, non-financial `not_checked | matched | mismatch` + qualitative `variance_note`, 1-click `clone_cycle`, and end-to-end Alias Masking including Print PDF text-layer omission.
- [x] Both user decisions locked with zero ambiguity: Auth Option A (Email + Password + optional TOTP 2FA + Zero-SMTP anti-prefetch Teams/LINE invite link copy; Option B removed) and Viewer Landing Option A (Latest Published default + 1-click Live tab; Option B removed).
- [x] All 4 real workstreams seeded with realistic, non-confidential Thai+English hybrid starter data and `DIST-01`..`DIST-10` placeholders.
- [x] Phase 2 Parallel Swarm plan guarantees zero file-ownership collisions and documents Windows OneDrive `node_modules` hygiene.
