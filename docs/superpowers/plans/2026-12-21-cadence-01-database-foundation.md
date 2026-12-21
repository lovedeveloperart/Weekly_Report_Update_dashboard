# Cadence — Plan 1: Database Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the complete Supabase database for Cadence: 15 tables, integrity and immutability triggers, RLS, the private storage bucket, the four RPCs, and local seed data. A pgTAP suite proves every database row of the blueprint's test matrix (T-01 to T-15).

**Architecture:** This plan adds no app code. All rules live in PostgreSQL: SQL migrations under `supabase/migrations/`, pgTAP tests under `supabase/tests/`, and a local seed. The blueprint already contains almost all of the SQL. This plan says which section goes into which migration, lists the few places where the plan deliberately differs from the blueprint, and gives the tests that prove each part.

**Tech Stack:** Supabase CLI (`supabase` npm package, v2), PostgreSQL 15+ (local Supabase stack in Docker), pgTAP, Node.js 22 (only to run the CLI).

**Spec:**
- Master: `docs/superpowers/specs/2026-12-21-weekly-work-tracker-design.md`
- Primary source for this plan: `docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md` (in this plan, "BP §x" means a section of this file)
- Seed: `docs/superpowers/specs/2026-12-21-workflows-and-seed-spec.md` §2 (in this plan, "WF §x" means a section of this file)

---

## Roadmap: where this plan sits

The spec covers 7 independent subsystems, so it is split into 7 plans. Each plan produces software that can be tested on its own. Write the next plan only after the previous one is merged, because each plan relies on the real interfaces of the one before it.

| # | Plan | Depends on | Main proof |
|---|---|---|---|
| **1** | **Database foundation (this file)** | — | `supabase test db` green (T-01 to T-15) |
| 2 | App foundation and auth: Next.js scaffold, security headers and CSP, middleware, Supabase clients, `/login` + TOTP, `/auth/accept-invite`, `/api/admin/users/*`, `scripts/bootstrap-admin.ts`, signed-URL API, Bangkok week helpers in TypeScript | 1 | T-10 (route part), T-16, T-17 |
| 3 | Design system and app shell: tokens, fonts, UI primitives, nav rail, Meeting Mode context and keyboard shortcuts | 2 | Component tests and a Meeting Mode veil test |
| 4 | Workstreams modules: milestones, tasks, backlog, issues, routine log with 12-week strip, cycle matrix with clone and alias mask, blockers hub, comments and follow-up flag | 3 | Server action tests and E2E per module |
| 5 | Weekly Review and snapshots: Live, Draft and Published views, Executive and Operational views, week selector, viewer landing, print/PDF route | 4 | E2E: prepare → publish → replay; print alias check |
| 6 | Deliverables: gallery, Quick Blur/Redact canvas, WebP compression, before/after slider | 3 | Canvas unit tests and an upload E2E |
| 7 | Settings and operations: team console, workspace settings, JSON export, deployment and 7-day resume runbook | 2 | E2E for admin-only access; runbook dry run |

**Before you start:** The master spec says `Status: Ready for User Approval`. The owner must approve the spec before Plan 1 runs (WF §4 pre-condition).

## Global Constraints

- Local prerequisite: Docker Desktop must be running, because `supabase start` needs it. On Windows, keep the working copy outside OneDrive (WF §4.1 Option 1).
- Timezone for every week calculation: `Asia/Bangkok`. Week format is ISO `IYYY-"W"IW`. The week_key regex is `^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$`.
- Canonical enums: copy them exactly from WF "Core Invariants" §4. Do not add or rename values.
- Zero financial columns. No column name may match `(amount|baht|thb|price|cost|rebate_val|revenue|currency|money)`.
- Every external URL column has `CHECK (... ~* '^https?://')`.
- Every `SECURITY DEFINER` function has `SET search_path = public, pg_temp`.
- `anon` has zero access: no table policies, no `EXECUTE` on any `public` function, no storage access.
- Auth settings in `supabase/config.toml`: sign-up disabled, email confirmations on, minimum password length 12, TOTP MFA enroll and verify enabled. No SMTP, no magic link, no OTP (BP §6.1).
- Storage bucket `deliverables`: `public = false`, 5 MB limit (`5242880`), MIME types only `image/webp` and `image/png`.
- Migration naming: `supabase/migrations/20261221000N00_<name>.sql`. Test naming: `supabase/tests/NNN_<name>.test.sql`.

### Deliberate deviations from the blueprint (apply everywhere)

1. **NULL-safe role checks.** In BP §5, the RPCs use `IF public.current_user_role() NOT IN ('admin','editor') THEN RAISE`. A deactivated user, or a user with no profile, gets `NULL`. `NULL NOT IN (...)` is `NULL`, so the check passes and the RPC runs. This breaks T-09. Write every such check as `IF COALESCE(public.current_user_role(), '') NOT IN ('admin','editor') THEN`. Do the same in `trg_profiles_security_guard`: `COALESCE(v_caller_role, '') <> 'admin'`.
2. **Revoke from `anon` explicitly.** Supabase grants `EXECUTE` to `anon` through default privileges, so `REVOKE ALL ... FROM PUBLIC` is not enough. In the first migration, add `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;`. Every `REVOKE` in the blueprint also becomes `FROM PUBLIC, anon`.
3. **Extract the week math.** The RPCs compute week bounds inline. This plan moves that math into two small functions (Task 6) so that year boundaries can be tested directly. Error codes and messages stay the same as the blueprint.

## Review Focus

These are the five failure modes most likely to hurt a real user that the blueprint's T-matrix does not test. Each one has a test in the task that owns the code.

1. **A deactivated user, or a user with no profile, calls an RPC.** Expected: `42501`, nothing written. Tested in Task 7 (`t09_null_role_rpcs`) and Task 8.
2. **`anon` calls an RPC or a helper function directly over PostgREST.** Expected: permission denied (`42501`). Tested in Task 4 (`t01_anon_functions`).
3. **Week math at the year boundary and around Bangkok midnight.** 2026-W53 runs from 28 Dec 2026 to 3 Jan 2027, and this happens next week. Monday 00:30 in Bangkok is still Sunday in UTC. Expected: correct `week_key`, `week_start` and `week_end`. Tested in Task 6.
4. **A task is reopened after it was captured in a published week.** Expected: `captured_in_snapshot_id` is cleared on the live row, the old snapshot payload stays the same, and the task is captured again in the next published week. Tested in Task 7 (`reopen_after_publish_recaptures`).
5. **The team re-prepares a draft after typing the headline, the internal notes and the featured picks.** Expected: these three fields are kept, and only the frozen payloads refresh. Tested in Task 7 (`reprepare_preserves_editorial`).

---

## File Structure

```
package.json                                   # Supabase CLI devDependency + db scripts (Plan 2 extends it)
.gitignore                                     # + supabase/.temp/, supabase/.branches/
.github/workflows/db-tests.yml                 # CI: supabase start + supabase test db
supabase/config.toml                           # local stack + auth settings (BP §6.1)
supabase/seed.sql                              # local demo seed (WF §2)
supabase/migrations/20261221000100_tables.sql          # BP §2.1–2.2
supabase/migrations/20261221000200_triggers.sql        # BP §2.3
supabase/migrations/20261221000300_rls.sql             # BP §4.1–4.3
supabase/migrations/20261221000400_storage.sql         # BP §4.4
supabase/migrations/20261221000500_week_helpers.sql    # deviation 3
supabase/migrations/20261221000600_snapshot_rpcs.sql   # BP §3, §5.1–5.3
supabase/migrations/20261221000700_cycle_routine_rpcs.sql # BP §5.4–5.5
supabase/tests/_helpers.psql                   # session helpers (\ir-included; not a test file)
supabase/tests/000_harness.test.sql
supabase/tests/010_schema.test.sql
supabase/tests/020_triggers.test.sql
supabase/tests/030_rls.test.sql
supabase/tests/040_storage.test.sql
supabase/tests/050_week_helpers.test.sql
supabase/tests/060_snapshots.test.sql
supabase/tests/070_cycle_routine.test.sql
supabase/tests/080_seed.test.sql
src/types/database.ts                          # generated, never hand-edited
```

**Test conventions (all test files):**
- Each file starts with `BEGIN; \ir _helpers.psql` and `SELECT plan(N);`, and ends with `SELECT * FROM finish(); ROLLBACK;`.
- Fixture slugs start with `t-` so they never collide with seed rows. Assert only on fixture rows, never on table-wide counts. Exception: the T-15 schema scan.
- When RLS blocks an `INSERT`, PostgreSQL raises `42501`. Use `throws_ok(..., '42501')`. When RLS blocks an `UPDATE` or `DELETE`, the statement silently affects 0 rows. Assert with `is((WITH x AS (UPDATE ... RETURNING 1) SELECT count(*) FROM x), 0::bigint, ...)`.

---

### Task 1: Supabase project and pgTAP harness

**Files:**
- Create: `package.json`, `supabase/config.toml` (via `npx supabase init`), `supabase/tests/_helpers.psql`, `supabase/tests/000_harness.test.sql`
- Modify: `.gitignore`

**Interfaces:**
- Produces, as session-scoped helpers in `pg_temp` (defined in `_helpers.psql`; each test file includes it with `\ir`):
  - `pg_temp.create_auth_user(p_email text) RETURNS uuid`: inserts a minimal confirmed row into `auth.users` and returns its id.
  - `pg_temp.login_as(p_user_id uuid) RETURNS void`: `set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true)`, then `SET LOCAL ROLE authenticated`.
  - `pg_temp.login_anon() RETURNS void`: clears the claims, then `SET LOCAL ROLE anon`.
  - `pg_temp.logout() RETURNS void`: `RESET ROLE`, then clears the claims (back to `postgres`).
- Produces npm scripts: `db:start` (`supabase start`), `db:reset` (`supabase db reset`), `test:db` (`supabase test db`), `db:types` (`supabase gen types typescript --local > src/types/database.ts`).

- [ ] **Step 1:** Run `npm init -y`, then `npm i -D supabase@^2`, then `npx supabase init`. Add the four scripts to `package.json`. Add `supabase/.temp/` and `supabase/.branches/` to `.gitignore`.
- [ ] **Step 2:** In `supabase/config.toml` set: `[auth] enable_signup = false`, `minimum_password_length = 12`; `[auth.email] enable_signup = false`, `enable_confirmations = true`; `[auth.mfa.totp] enroll_enabled = true`, `verify_enabled = true`.
- [ ] **Step 3: Write the failing test** `000_harness.test.sql` with `plan(4)`:

```sql
SELECT pg_temp.create_auth_user('h@t.local') AS uid \gset
SELECT pg_temp.login_as(:'uid');
SELECT is(auth.uid(), :'uid'::uuid, 'login_as sets auth.uid()');
SELECT is(current_user::text, 'authenticated', 'login_as switches role');
SELECT pg_temp.login_anon();
SELECT is(auth.uid(), NULL, 'anon has no uid');
SELECT is(current_user::text, 'anon', 'login_anon switches role');
```

- [ ] **Step 4:** Run `npm run db:start && npm run test:db`. Expected: FAIL, because `pg_temp.create_auth_user` does not exist.
- [ ] **Step 5:** Write `_helpers.psql` with the four functions above (`LANGUAGE plpgsql`; `create_auth_user` sets `instance_id = '00000000-0000-0000-0000-000000000000'`, `aud = 'authenticated'`, `role = 'authenticated'`, `email_confirmed_at = now()`).
- [ ] **Step 6:** Run `npm run test:db`. Expected: `000_harness.test.sql .. ok`.
- [ ] **Step 7: Commit:** `git add -A && git commit -m "chore(db): supabase project and pgTAP harness"`

---

### Task 2: Tables (15) and the financial-column guard

**Files:**
- Create: `supabase/migrations/20261221000100_tables.sql`, `supabase/tests/010_schema.test.sql`
- Modify: `supabase/tests/_helpers.psql`

**Interfaces:**
- Consumes: the Task 1 helpers.
- Produces: all 15 tables, with column names and types exactly as in BP §2.2.
- Produces these fixture helpers (run as `postgres`) in `_helpers.psql`:
  - `pg_temp.create_user(p_email text, p_role text, p_tier text DEFAULT NULL) RETURNS uuid`: calls `create_auth_user`, then inserts into `profiles` (`full_name = p_email`; `default_view = 'executive'` when `p_tier = 'head_of_procurement'`, otherwise `'operational'`).
  - `pg_temp.make_workstream(p_slug text, p_status text DEFAULT 'active') RETURNS uuid`
  - `pg_temp.make_task(p_ws uuid, p_status text, p_visibility text DEFAULT 'leadership_visible') RETURNS uuid`
  - `pg_temp.make_issue(p_ws uuid, p_status text, p_visibility text DEFAULT 'leadership_visible') RETURNS uuid`
  - `pg_temp.make_link_deliverable(p_ws uuid, p_week_key text, p_visibility text DEFAULT 'leadership_visible') RETURNS uuid` (`deliverable_type = 'link'`, `external_url = 'https://example.com'`)

- [ ] **Step 1: Write the failing test** `010_schema.test.sql`:
  - `tables_exist`: `has_table('public', t, ...)` for each of the 15 table names in BP §2.2.
  - `t15_zero_financial_columns`: `is((SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name ~* '(amount|baht|thb|price|cost|rebate_val|revenue|currency|money)'), 0::bigint)`.
  - `week_key_rejects_w54`: `throws_ok($$INSERT INTO public.deliverables (... week_key='2026-W54' ...)$$, '23514')`.
  - `primary_link_rejects_javascript`: `throws_ok($$UPDATE public.workstreams SET primary_link='javascript:alert(1)' WHERE slug='t-a'$$, '23514')`.
  - `viewer_requires_tier`: `throws_ok($$SELECT pg_temp.create_user('v@t.local','viewer',NULL)$$, '23514')`.
  - `settings_singleton`: `throws_ok($$INSERT INTO public.workspace_settings (id) VALUES (2)$$, '23514')`.
- [ ] **Step 2:** Run `npm run test:db`. Expected: FAIL, the tables do not exist.
- [ ] **Step 3:** Write the migration. Copy BP §2.1 and all 15 table blocks of §2.2 verbatim, in BP order (`weekly_snapshots` comes before `tasks`, because `tasks` references it). Put deviation 2 (`ALTER DEFAULT PRIVILEGES ... FROM PUBLIC, anon`) at the very top. Insert the singleton row: `INSERT INTO public.workspace_settings (id) VALUES (1) ON CONFLICT DO NOTHING;`.
- [ ] **Step 4:** Add the fixture helpers to `_helpers.psql`.
- [ ] **Step 5:** Run `npx supabase db reset && npm run test:db`. Expected: `000` and `010` both ok.
- [ ] **Step 6: Commit:** `git add supabase && git commit -m "feat(db): core tables"`

---

### Task 3: Integrity and immutability triggers

**Files:**
- Create: `supabase/migrations/20261221000200_triggers.sql`, `supabase/tests/020_triggers.test.sql`

**Interfaces:**
- Consumes: the Task 2 tables and fixture helpers.
- Produces: every function and trigger in BP §2.3 (`trg_tasks_lifecycle` through `trg_comments_guard`), plus `public.recompute_milestone_progress(uuid)`. The snapshot immutability triggers (`trg_weekly_snapshots_guard`, `trg_snapshot_internal_notes_guard`) are also created here; Task 7 tests them together with the RPCs.

- [ ] **Step 1: Write the failing test** `020_triggers.test.sql` (all run as `postgres`):
  - `task_done_sets_completed_at`: insert a `todo` task, update it to `done`, then `isnt(completed_at, NULL)`.
  - `task_reopen_clears_completed_and_capture`: set `completed_at` and `captured_in_snapshot_id` on a done task (set `session_replication_role = replica` only for the setup update, then back to `origin`), update the status to `in_progress`, then both fields `IS NULL`.
  - `task_milestone_other_workstream_rejected`: `throws_ok(..., '23514', 'milestone_id must belong to the same workstream_id')`.
  - `milestone_auto_progress`: a milestone with `manual_progress = false` and 4 linked tasks, 1 of them `done`. Expected `progress_percent = 25`.
  - `milestone_manual_progress_untouched`: with `manual_progress = true` and `progress_percent = 70`, marking a task done keeps `70`.
  - `cycle_entity_invalid_stage_rejected`: `current_stage_id = 'stage_9'` raises an error.
  - `cycle_stage_in_use_cannot_be_removed`: removing `stage_3` from `stages` while an entity is on `stage_3` raises an error.
  - `routine_run_template_other_workstream_rejected`: `throws_ok(..., '23514')`.
  - `comment_internal_followup_rejected`: insert a `team_internal` comment with `is_followup_flag = true`, expect `throws_ok(..., '23514')`.
  - `action_item_done_resolves_comment`: action item linked to a `leadership_visible` follow-up comment; set the item to `done`, then the comment has `is_resolved = true`.
  - `action_item_internal_source_rejected`: `source_comment_id` points to a `team_internal` comment, expect an error.
  - `last_admin_cannot_be_deactivated`: the only admin is set `is_active = false`, expect `throws_ok(..., '23514')`.
- [ ] **Step 2:** Run `npm run test:db`. Expected: FAIL on `020`.
- [ ] **Step 3:** Copy BP §2.3 verbatim into the migration. Apply deviation 1 inside `trg_profiles_security_guard`.
- [ ] **Step 4:** Run `npx supabase db reset && npm run test:db`. Expected: all ok.
- [ ] **Step 5: Commit:** `feat(db): integrity and immutability triggers`

---

### Task 4: Security helpers and RLS on all 15 tables

**Files:**
- Create: `supabase/migrations/20261221000300_rls.sql`, `supabase/tests/030_rls.test.sql`

**Interfaces:**
- Produces:
  - `public.current_user_role() RETURNS text`
  - `public.get_team_roster() RETURNS TABLE(id uuid, full_name text, role text, viewer_tier text, is_active boolean)`
  - `public.is_deliverable_object_captured(text) RETURNS boolean`
  - `public.can_viewer_access_target(text, uuid) RETURNS boolean`
  - All are `EXECUTE`-able by `authenticated` only (BP §4.1 + deviation 2).
- Produces policies for every cell of the BP §4.2 matrix. BP §4.3 gives only examples. Write one policy per cell and follow the §4.3 naming and `(SELECT public.current_user_role())` pattern.

- [ ] **Step 1: Write the failing test** `030_rls.test.sql`. Fixture: users `admin`, `editor`, `viewer` (tier `manager`), and `editor2`; workstream `t-a` (active) and `t-arch` (archived); for each of milestones, tasks, issues, deliverables, routine_runs and cycle_entities, one `team_internal` row and one `leadership_visible` row; comments on a leadership task and on an internal task.
  - `t01_anon_tables`: after `login_anon()`, for each of the 15 tables, `is((SELECT count(*) FROM public.<t>), 0::bigint)`.
  - `t01_anon_functions`: after `login_anon()`, `throws_ok` with `'42501'` for `SELECT public.get_team_roster()` and `SELECT public.current_user_role()`.
  - `t02_viewer_sees_only_leadership`: for each of the 6 tables plus `comments`, as viewer, `is((SELECT count(*) FROM public.<t> WHERE visibility='team_internal'), 0::bigint)` and the fixture's `leadership_visible` row is visible.
  - `t04_viewer_profiles_own_row`: as viewer, `SELECT count(*) FROM profiles` = 1. `get_team_roster()` returns ≥ 4 rows, and the roster has no `email` key: `ok(NOT EXISTS (SELECT 1 FROM json_object_keys((SELECT row_to_json(r) FROM public.get_team_roster() r LIMIT 1)) k WHERE k = 'email'))`.
  - `t05_viewer_comment_guard`: as viewer, `INSERT` a comment on the `team_internal` task throws `42501`. `UPDATE` of own comment `SET is_followup_flag = true` raises an error (trigger). `UPDATE` of own `body` affects 1 row. As editor, `INSERT` with `visibility='team_internal', is_followup_flag=true` throws `23514`.
  - `t07_viewer_writes_blocked`: as viewer, `INSERT` into tasks, issues and milestones throws `42501`; `UPDATE` and `DELETE` on tasks affect 0 rows.
  - `t08_editor_boundary`: as editor, `UPDATE workstreams SET status='archived'` affects 0 rows. `DELETE FROM workstreams` affects 0 rows. `UPDATE workspace_settings` affects 0 rows. Changing `editor2`'s `role` affects 0 rows. Normal task update affects 1 row. As admin, archiving `t-a` affects 1 row.
  - `t09_deactivated_user_sees_nothing`: as `postgres`, set the editor's `is_active = false`, then `login_as(editor)`: `SELECT count(*) FROM tasks` = 0.
- [ ] **Step 2:** Run `npm run test:db`. Expected: FAIL on `030`.
- [ ] **Step 3:** Write the migration: BP §4.1 functions (with deviation 2), the `ENABLE ROW LEVEL SECURITY` block from §4.3, then one policy per §4.2 cell. Write no policy for `anon`.
- [ ] **Step 4:** Run `npx supabase db reset && npm run test:db`. Expected: all ok.
- [ ] **Step 5: Commit:** `feat(db): security helpers and RLS policy matrix`

---

### Task 5: Private storage bucket and object policies

**Files:**
- Create: `supabase/migrations/20261221000400_storage.sql`, `supabase/tests/040_storage.test.sql`

**Interfaces:**
- Produces: the bucket `deliverables` and four `storage.objects` policies, exactly as in BP §4.4. There is no `UPDATE` policy, so objects cannot be changed.

- [ ] **Step 1: Write the failing test** `040_storage.test.sql`. Fixture: workstream `t-a`; an object row inserted as `postgres` into `storage.objects` with `bucket_id='deliverables'` and `name = '<ws_id>/<uuid>.webp'`; a second object referenced by a deliverable whose `captured_in_snapshot_id` is set (set it with `session_replication_role = replica`).
  - `bucket_private`: `SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id='deliverables'` returns `false`, `5242880`, `{image/webp,image/png}`.
  - `t10_viewer_no_direct_select`: as viewer, `count(*)` on `storage.objects` where `bucket_id='deliverables'` = 0.
  - `t01_anon_no_storage`: the same check as anon = 0.
  - `editor_insert_path_grammar`: as editor, insert `'<ws_id>/<uuid>.webp'` succeeds; `'<ws_id>/x.svg'` throws `42501`; a path under `t-arch` (archived) throws `42501`.
  - `t08_editor_cannot_delete_captured`: as editor, `DELETE` of the captured object affects 0 rows; `DELETE` of the uncaptured object affects 1 row.
  - `t08_admin_emergency_purge`: as admin, `DELETE` of the captured object affects 1 row.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Copy BP §4.4 "Bucket Configuration" and the four policies verbatim.
- [ ] **Step 4:** Run `npx supabase db reset && npm run test:db`. Expected: all ok.
- [ ] **Step 5: Commit:** `feat(db): private deliverables bucket and storage policies`

---

### Task 6: Bangkok ISO-week helpers

**Files:**
- Create: `supabase/migrations/20261221000500_week_helpers.sql`, `supabase/tests/050_week_helpers.test.sql`

**Interfaces:**
- Produces (both `IMMUTABLE`/`STABLE` SQL or plpgsql, `EXECUTE` for `authenticated` only):
  - `public.bangkok_week_key(p_ts timestamptz DEFAULT now()) RETURNS text`: `to_char(p_ts AT TIME ZONE 'Asia/Bangkok', 'IYYY-"W"IW')`.
  - `public.iso_week_bounds(p_week_key text) RETURNS TABLE(week_start date, week_end date)`: raises `22023` `'Invalid ISO week_key format: %'` when the regex fails, and `22023` `'ISO week % does not exist in calendar'` when the week number is greater than the number of ISO weeks in that year.
  - `public.week_cutoff_at(p_week_end date) RETURNS timestamptz`: `(p_week_end + 1)::timestamp AT TIME ZONE 'Asia/Bangkok' - interval '1 millisecond'` (Sunday `23:59:59.999+07`).

- [ ] **Step 1: Write the failing test** `050_week_helpers.test.sql`:

```sql
SELECT is(public.bangkok_week_key('2026-12-27 17:30:00+00'), '2026-W53', 'Mon 00:30 BKK is already W53');
SELECT is(public.bangkok_week_key('2026-12-27 16:59:59+00'), '2026-W52', 'Sun 23:59 BKK is still W52');
SELECT is(public.bangkok_week_key('2027-01-03 12:00:00+00'), '2026-W53', 'Jan 3 2027 belongs to 2026-W53');
SELECT results_eq($$SELECT * FROM public.iso_week_bounds('2026-W53')$$, $$VALUES ('2026-12-28'::date, '2027-01-03'::date)$$);
SELECT results_eq($$SELECT * FROM public.iso_week_bounds('2026-W01')$$, $$VALUES ('2025-12-29'::date, '2026-01-04'::date)$$);
SELECT results_eq($$SELECT * FROM public.iso_week_bounds('2027-W01')$$, $$VALUES ('2027-01-04'::date, '2027-01-10'::date)$$);
SELECT throws_ok($$SELECT * FROM public.iso_week_bounds('2025-W53')$$, '22023');
SELECT throws_ok($$SELECT * FROM public.iso_week_bounds('2026-53')$$, '22023');
SELECT is(public.week_cutoff_at('2026-12-20'), '2026-12-20 23:59:59.999+07'::timestamptz);
```

- [ ] **Step 2:** Run the tests. Expected: FAIL, the functions do not exist.
- [ ] **Step 3:** Implement the three functions. For `iso_week_bounds`, `week_start` is `to_date(p_week_key, 'IYYY-"W"IW')`; the year has 53 weeks only if `to_char(make_date(year, 12, 28), 'IW') = '53'`.
- [ ] **Step 4:** Run the tests. Expected: ok.
- [ ] **Step 5: Commit:** `feat(db): bangkok ISO week helpers`

---

### Task 7: Snapshot RPCs: prepare and publish

**Files:**
- Create: `supabase/migrations/20261221000600_snapshot_rpcs.sql`, `supabase/tests/060_snapshots.test.sql`
- Modify: `supabase/tests/_helpers.psql`

**Interfaces:**
- Consumes: the Task 6 functions, the Task 3 immutability triggers, and `current_user_role()`.
- Produces:
  - `public._build_visibility_payload(text, text, date, date, timestamptz)` and `public._build_snapshot_payloads(text, date, date, timestamptz)`: internal; no one may execute them (BP §5.1 revokes).
  - `public.prepare_weekly_draft(p_week_key text DEFAULT NULL) RETURNS jsonb` with keys `snapshot_id, week_key, week_start, week_end, cutoff_at, is_new, summary_metrics`.
  - `public.publish_weekly_snapshot(p_snapshot_id uuid) RETURNS jsonb` (audit counts as in BP §5.3).
  - The payload JSON shape follows BP §3 exactly. Plan 5 renders it, so no key may be renamed.
- Produces this helper: `pg_temp.clear_snapshots() RETURNS void`. Run as `postgres`, it disables user triggers on `weekly_snapshots` and `snapshot_internal_notes`, deletes all rows in `action_items`, `snapshot_internal_notes` and `weekly_snapshots`, then enables the triggers again. It lets snapshot tests run on a seeded database. The test's `ROLLBACK` undoes everything.

- [ ] **Step 1: Write the failing test** `060_snapshots.test.sql`. Every test starts with `SELECT pg_temp.clear_snapshots();`, then logs in as editor unless it says otherwise. `:prev` is `public.bangkok_week_key(now() - interval '7 days')` and `:curr` is `public.bangkok_week_key()`.
  - `t03_viewer_draft_and_internal_notes`: prepare `:prev` and publish it (headline set first), then prepare `:curr` as a draft. As viewer: `weekly_snapshots` shows only the published row; `snapshot_internal_notes` count = 0; `INSERT`/`UPDATE`/`DELETE` on `snapshot_internal_notes` are blocked (`42501` or 0 rows).
  - `t07_viewer_rpcs_blocked`: as viewer, `throws_ok` `'42501'` for `prepare_weekly_draft()` and `publish_weekly_snapshot(<id>)`. As anon, the same two calls throw `'42501'`.
  - `t09_null_role_rpcs`: as `postgres`, set the editor `is_active = false`, then `login_as(editor)`: `prepare_weekly_draft()` throws `'42501'`, and `weekly_snapshots` count is unchanged.
  - `prepare_rejects_future_and_old_weeks`: `prepare_weekly_draft(public.bangkok_week_key(now() + interval '7 days'))` throws `22023`; the same for `now() - interval '14 days'`.
  - `reprepare_preserves_editorial`: prepare `:curr`, set `headline='Hello W'`, `featured_deliverable_ids` = one leadership link deliverable of `:curr`, `snapshot_internal_notes.notes='prep'`. Prepare `:curr` again. Then `is_new = false` and all three values are unchanged.
  - `t11_delta_capture`: task X is `done` with `completed_at = now()`, which is in `:curr`. Prepare and publish `:prev`; X is not in `:prev`'s `leadership_payload` and `X.captured_in_snapshot_id IS NULL`. Prepare and publish `:curr`; `X.captured_in_snapshot_id` = `:curr`'s id, and no task id appears in both payloads.
  - `t12_carry_over_scope`: fixture workstreams active, maintenance and archived. Tasks: backlog (active), todo (active), in_progress (maintenance), blocked (archived), done (active). Issues: open (active), resolved (active). Publish `:curr`. Then `carry_over_count = 1` only on the todo task, the in_progress task and the open issue; all others are `0`. In `leadership_payload`, the todo task's frozen `carry_over_count = 0` (pre-increment). Calling `publish_weekly_snapshot` again throws `22023`.
  - `t13_post_publish_immutability`: after publishing, these succeed: `UPDATE headline`; `UPDATE featured_deliverable_ids` to a valid subset; `UPDATE snapshot_internal_notes.notes`. These are rejected: direct `INSERT` with `status='published'`; `UPDATE status='draft'`; `UPDATE leadership_payload`; `UPDATE internal_payload`; `DELETE FROM snapshot_internal_notes`; setting `featured_deliverable_ids` to a `team_internal` deliverable id; `DELETE FROM weekly_snapshots`. Afterwards, `status` is still `'published'`.
  - `t15_payload_has_no_internal_items`: fixture with one `team_internal` task and one `leadership_visible` task, both `done`. After publishing, `leadership_payload::text` does not contain the internal task id, and `internal_payload::text` does contain it.
  - `reopen_after_publish_recaptures`: done task Y is captured in `:prev`. Update Y to `in_progress`: `captured_in_snapshot_id IS NULL`, and `:prev`'s `leadership_payload` still lists Y as completed. Update Y to `done` and publish `:curr`: Y is captured by `:curr`.
- [ ] **Step 2:** Run the tests. Expected: FAIL, the functions do not exist.
- [ ] **Step 3:** Copy BP §5.1, §5.2 and §5.3 SQL with these changes: deviation 1 on every role check; deviation 2 on every `REVOKE`; replace the inline week math with `iso_week_bounds`, `bangkok_week_key` and `week_cutoff_at`, keeping the blueprint's error messages and codes.
- [ ] **Step 4:** Run `npx supabase db reset && npm run test:db`. Expected: all ok.
- [ ] **Step 5: Commit:** `feat(db): prepare and publish weekly snapshot RPCs`

---

### Task 8: `clone_cycle` and `ensure_weekly_routine_run`

**Files:**
- Create: `supabase/migrations/20261221000700_cycle_routine_rpcs.sql`, `supabase/tests/070_cycle_routine.test.sql`

**Interfaces:**
- Produces:
  - `public.clone_cycle(p_source_cycle_id uuid, p_new_name text, p_deactivate_source boolean DEFAULT true) RETURNS jsonb`: copied from BP §5.4.
  - `public.ensure_weekly_routine_run(p_template_id uuid, p_week_key text DEFAULT NULL) RETURNS uuid`: the id of the existing or new run. It is `SECURITY INVOKER`. It asserts `COALESCE(current_user_role(), '') IN ('admin','editor')`, otherwise it raises `42501`. A `NULL` week means `bangkok_week_key()`, and the week is validated with `iso_week_bounds`. It uses `INSERT ... ON CONFLICT (template_id, week_key) DO NOTHING`, then `SELECT id`. The `step_states` projection is exactly as in BP §5.5.

- [ ] **Step 1: Write the failing test** `070_cycle_routine.test.sql`:
  - `t14_clone_cycle`: source cycle `Q4 T` with 10 entities at mixed stages, statuses, notes and links. `clone_cycle(src, 'Q1 T')` gives a new cycle with `is_active = true`, a source with `is_active = false`, and 10 entities. `display_name`, `alias_code`, `owner_id`, `visibility` and `sort_order` are equal to the source (compare with `results_eq` ordered by `sort_order`). All entities have `current_stage_id='stage_1'`, `reconciliation_status='not_checked'`, and `variance_note`, `external_link`, `last_checked_at`, `checked_by` and `due_date` all `NULL`.
  - `clone_blank_name_rejected`: `clone_cycle(src, '  ')` throws `22023`.
  - `clone_archived_rejected`: on an archived workstream, throws `22023`.
  - `ensure_run_idempotent`: calling it twice for the same template and week returns the same id, and there is 1 row.
  - `ensure_run_snapshot_of_template`: after the run is created, editing the template's `steps` leaves the run's `step_states` unchanged; each step has `checked = false`.
  - `t07_viewer_rpcs_blocked`: as viewer, `clone_cycle` and `ensure_weekly_routine_run` throw `'42501'`. As anon and as a deactivated editor, the same (T-01, Review Focus 1).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement both functions (deviations 1 and 2 apply).
- [ ] **Step 4:** Run `npx supabase db reset && npm run test:db`. Expected: all ok.
- [ ] **Step 5: Commit:** `feat(db): clone_cycle and ensure_weekly_routine_run`

---

### Task 9: Local seed data

**Files:**
- Create: `supabase/seed.sql`, `supabase/tests/080_seed.test.sql`
- Modify: `supabase/config.toml` (`[db.seed] sql_paths = ["./seed.sql"]`)

**Interfaces:**
- Consumes: all RPCs.
- Produces: demo data for local development only. Production gets data from `scripts/bootstrap-admin.ts` in Plan 2, which reuses the same SQL body.
- Demo users (local only, password `cadence-local-dev-1`): `owner@cadence.local` (admin), `ba@cadence.local` (editor), `manager@cadence.local` (viewer, `manager`), `head@cadence.local` (viewer, `head_of_procurement`). These correspond to WF §2.2.

- [ ] **Step 1: Write the failing test** `080_seed.test.sql` (reads seeded rows, no fixtures):
  - `seed_workstreams`: the slugs `procurement-dashboard`, `partnership-dashboard`, `it-asset-data-dashboard`, `sub-contract-dashboard` exist, with the status, health and `enabled_modules` from WF §2.3.
  - `seed_distributors`: the active cycle of `partnership-dashboard` has 10 entities, with `alias_code` values `DIST-01` to `DIST-10`.
  - `seed_prev_week_published`: exactly 1 published snapshot, with `week_key = bangkok_week_key(now() - interval '7 days')` and the WF §2.9 headline. Its `snapshot_internal_notes.notes` is the WF §2.9 text.
  - `seed_action_items`: 2 open items linked to that snapshot, with `due_week = bangkok_week_key()`.
  - `seed_zero_deliverables`: `count(*) FROM deliverables` = 0.
  - `seed_no_money_text`: no `tasks`, `issues` or `cycle_entities` text column matches `'(฿|บาท|THB)'`.
  - `seed_idempotent`: running the seed body again (`\ir ../seed.sql`) changes no counts.
- [ ] **Step 2:** Run `npx supabase db reset && npm run test:db`. Expected: FAIL on `080`.
- [ ] **Step 3:** Write `seed.sql` from WF §2.1–2.9. Compute `curr_week`, `prev_week`, `prev_week_2` and `prev_week_3` with `bangkok_week_key(now() - n * interval '7 days')`. Guard every insert by its unique key (WF §2.9 "Idempotency"). Create the starter snapshot through the real RPCs: `set_config('request.jwt.claims', <owner>)`, then `prepare_weekly_draft(prev_week)`, then update the headline and notes, then `publish_weekly_snapshot`. Skip all of this if the snapshot already exists.
- [ ] **Step 4:** Run `npx supabase db reset && npm run test:db`. Expected: all files ok, including `060`, which still passes on the seeded database because of `clear_snapshots()`.
- [ ] **Step 5: Commit:** `feat(db): idempotent local seed`

---

### Task 10: Generated types and CI

**Files:**
- Create: `src/types/database.ts` (generated), `.github/workflows/db-tests.yml`

**Interfaces:**
- Produces: `src/types/database.ts`, which exports `Database`. Plan 2 imports it as `import type { Database } from '@/types/database'`.

- [ ] **Step 1:** Run `npm run db:types`. Expected: the file contains `weekly_snapshots`, `prepare_weekly_draft` and `clone_cycle`.
- [ ] **Step 2:** Write the workflow. Trigger: `pull_request` and `push`, path filter `supabase/**`. Steps: `actions/checkout@v4`, `supabase/setup-cli@v1` (`version: latest`), `supabase start`, `supabase test db`, then `supabase gen types typescript --local > /tmp/db.ts && diff -u src/types/database.ts /tmp/db.ts`. The last step fails when the committed types are stale.
- [ ] **Step 3:** Push the branch and check the run with `gh api repos/{owner}/{repo}/actions/runs?branch=<branch>`. Expected: `conclusion: success`.
- [ ] **Step 4: Commit:** `chore(db): generated types and CI test workflow`

---

## Definition of Done (Plan 1)

- `npx supabase db reset && npm run test:db` passes all 9 test files on a clean machine.
- The CI workflow is green on the branch.
- Every T-ID from T-01 to T-15 in BP §8 has at least one named pgTAP test. T-10 (route part), T-16 and T-17 belong to Plan 2.
- No migration contains `NOT IN ('admin'` without `COALESCE`, and none contains a `REVOKE ... FROM PUBLIC;` without `anon`. Check with: `grep -nE "current_user_role\(\) NOT IN|FROM PUBLIC;" supabase/migrations/*.sql`, which must print nothing.
