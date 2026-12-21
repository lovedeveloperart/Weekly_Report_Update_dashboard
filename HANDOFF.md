# Cadence — Handoff (Build complete, Tasks 1–16)

- **Date:** 2026-12-21
- **Branch:** `claude/great-planck-t8qu5v`. Everything is pushed. It is **not merged into `main` yet**: `main` is still at `f1ed4a8` (specs, plan and SQL only).
- **User language:** talk to the user in **Thai**, with technical terms in English. The app UI is Thai + English and contains zero emoji.
- **Previous handoff** (written before the build, by Antigravity): `docs/archive/HANDOFF-2026-12-21-pre-build.md`.
- **Source of truth:**
  - Specs: `docs/superpowers/specs/*.md` (4 files)
  - Plan: `docs/superpowers/plans/2026-12-21-cadence-implementation-plan.md` (16 tasks)
  - Ops guide: `docs/deployment-runbook.md`

---

## 1. Status at a glance

| Area | State |
|---|---|
| Implementation plan Tasks 1–16 | **All done**, committed one task per commit (see §5) |
| Full verification gate | **Green**: SQL 5/5 files · Vitest 17 files / 100 tests · `tsc` · `eslint --max-warnings 0` · `next build` · Playwright 7/7 |
| Production deployment (Vercel + Supabase cloud) | **Not done.** Only the local Supabase stack has been used (see §9) |
| Merge to `main` | **Not done.** It needs the user's go-ahead (PR or merge) |

---

## 2. Architecture & tech stack

- **Hosting:** Next.js 15 App Router (React 19, TypeScript 6, Tailwind CSS v4) on Vercel Hobby.
- **Backend:** Supabase Free: Postgres 17 locally (spec says 15+), Auth, a private Storage bucket and RLS on all 15 tables. Strictly 2 cloud accounts and $0/month.
- **Security lives in the database:**
  - RLS, triggers and 5 SQL RPCs.
  - The UI never decides access. It only hides controls.
  - Server code uses the caller's own JWT (`createServerSupabaseClient`).
  - The service-role client (`createAdminSupabaseClient`) is used only after an RLS-scoped check: in admin routes, for signing URLs, and in the bootstrap script.
- **Data flow for the Weekly Review:**
  - **Live:** the `live_weekly_preview()` RPC calls the same SQL builder that `publish_weekly_snapshot()` uses, so Live shows exactly what would be frozen.
  - **Snapshots:** read `weekly_snapshots.leadership_payload` (frozen JSONB). Admin/editor also get `snapshot_internal_notes.internal_payload`.
  - **One renderer for both:** `mergePayloads()` tags internal items as `visibility: 'team_internal'`, and the Meeting Mode veil (`projectMeetingSafeView`) strips them.
- **Libraries:**
  - Auth: `@supabase/ssr` with cookie sessions, refreshed in `src/middleware.ts`.
  - Validation: Zod 4 in `src/lib/validation/schemas.ts`.
  - Dates: `date-fns` + `@date-fns/tz` (Asia/Bangkok ISO weeks).
  - Icons: `lucide-react` (strokeWidth 1.5).
  - Fonts: IBM Plex Sans / Sans Thai / Mono via `next/font`.
- **Tests:**
  - Unit and integration: Vitest + Testing Library (jsdom).
  - SQL: pgTAP through `supabase test db`.
  - E2E: Playwright against a production build on a freshly reset local DB.

### Dependencies (package.json)

| Kind | Packages |
|---|---|
| Runtime | `next@^15.5`, `react`/`react-dom@^19.3`, `@supabase/ssr`, `@supabase/supabase-js`, `zod@^4`, `date-fns@^4`, `@date-fns/tz`, `lucide-react`, `server-only` |
| Dev | `typescript@^6`, `tailwindcss@^4` + `@tailwindcss/postcss`, `eslint@9` + `eslint-config-next@15` + `@eslint/eslintrc`, `vitest@^5` + `@vitejs/plugin-react` + `jsdom` + `@testing-library/{react,jest-dom,user-event}`, `@playwright/test@1.63.0` (pinned to the preinstalled browser), `supabase@^2` (CLI), `tsx` |

### Scripts

`dev`, `build`, `start`, `lint`, `typecheck`, `test` (vitest), `test:e2e` (playwright), `db:start`, `db:reset`, `test:db`, `db:types` (regenerates `src/types/supabase.generated.ts`).

---

## 3. Repository layout (what exists now)

```
supabase/
  config.toml                 # local stack; auth locked: [auth] enable_signup=false, min password 12,
                              #   email confirmations on, TOTP MFA on. NOTE: [auth.email] enable_signup MUST stay true
  migrations/0001..0003       # original audited schema, RLS+storage, RPCs (written before the build)
  migrations/0004_function_privileges.sql      # revoke anon/PUBLIC EXECUTE on every public function
  migrations/0005_fix_storage_insert_policy.sql# storage upload policy fix (objects.name)
  migrations/0006_live_weekly_preview.sql      # Live Weekly Review RPC
  seed.sql                    # idempotent demo seed (4 workstreams, DIST-01..10, W-1 published snapshot)
  tests/*.test.sql            # 5 pgTAP suites
scripts/bootstrap-admin.ts    # first admin (env-driven); run BEFORE seed on production
src/
  middleware.ts               # nonce CSP + headers, session refresh, /login redirect, aal2 step-up, /settings admin guard
  app/layout.tsx              # fonts; awaits headers() so every page is dynamic and gets the CSP nonce
  app/(app)/layout.tsx        # profile/workstreams/settings, Supabase-pause notice, MeetingModeProvider, AppShell
  app/(app)/{weekly,weekly/[weekKey],workstreams,workstreams/[slug],deliverables,blockers,settings,account}/page.tsx
  app/(print)/weekly/[weekKey]/print/page.tsx  # A4 brief; weekKey = YYYY-Www | live
  app/login, app/auth/accept-invite, app/auth/sign-out, app/robots.ts, app/page.tsx (-> /weekly)
  app/api/admin/users/invite | users/[id] (PATCH) | users/[id]/reset-link | export-backup
  app/api/deliverables/signed-urls
  components/ui/*             # StatusPill, CarryOverBadge, BlockerAgePill, EditorialCard, EmptyState, Button, Modal, Field...
  components/layout/*         # AppShell, MeetingModeProvider, MeetingHotkeys + MeetingModeServerSync, PageHeader
  components/{auth,deliverables,routines,cycles,blockers,comments,settings,workstreams,weekly}/*
  lib/actions/*               # 'use server' actions (snapshots, workstreams, routines, cycles, comments-actions,
                              #   deliverables, settings) + result.ts (Thai error mapping) + session.ts
  lib/domain/*                # iso-week, carry-over, weekly-diff, weekly-view, snapshot-projection, alias-mask,
                              #   cycle-summary, glossary (all pinned Thai/EN copy), datetime
  lib/supabase/*              # client/server/admin clients, env, signed-urls, roster, availability (pause detection)
  lib/weekly/load.ts          # server loaders for Live / snapshot views
  lib/meeting-cookie.ts, lib/meeting-mode-server.ts, lib/http.ts, lib/auth/guards.ts, lib/security/headers.ts
  types/database.ts           # enum unions, narrowed rows, SnapshotPayloadV1; supabase.generated.ts (generated)
tests/unit/*, tests/integration/*, tests/e2e/* (spec, global-setup, helpers, fixtures-sample.png)
docs/deployment-runbook.md    # Thai+EN: local dev, Supabase/Vercel setup, invites, weekly cycle, 7-day pause, backup, purge
```

---

## 4. Locked decisions & business logic (do not reopen)

1. **No money, anywhere.** No baht, PO values or rebate figures in the schema, payloads, UI or PDF. The Partnership module tracks 7 stages, `not_checked | matched | mismatch` and a qualitative note only. This is enforced by a static audit test and seed tests.
2. **Auth is Option A only.**
   - Invite-only: email + password (at least 12 characters), with optional TOTP 2FA.
   - No SMTP, no magic link and no email OTP. The static audit fails on `signInWithOtp`, `inviteUserByEmail` or `signUp(`.
   - Admin creates links with `generateLink` and copies the app-hosted `/auth/accept-invite?token_hash=…&type=invite|recovery` into Teams or LINE.
   - A `GET` of that page verifies nothing. Only the human click calls `verifyOtp`.
3. **Viewer landing is Option A.**
   - Viewers land on the latest **published** snapshot. `?mode=live` shows Live with leadership-visible data only.
   - With no published snapshot yet, viewers fall back to Live.
   - Admin and editor always land on Live.
   - Head of Procurement defaults to Executive View. Manager defaults to Operational View.
4. **Visibility.**
   - `team_internal` rows and `snapshot_internal_notes` never reach viewers (RLS).
   - In Meeting Mode and in print they reach **nobody**: the server drops them, so they are not in the DOM or the RSC payload.
5. **Weeks and carry-over.**
   - ISO Monday–Sunday weeks in Asia/Bangkok.
   - A draft can be prepared for the current week, or for the previous week if it is not published.
   - Delta capture uses `captured_in_snapshot_id` with a cutoff (the past week caps at Sunday 23:59:59.999+07).
   - Carry-over adds +1 only to `todo | in_progress | blocked` tasks and `open | in_progress` issues in `active | maintenance` workstreams, once per week (`last_carried_week_key`).
   - Backlog tasks never carry over.
6. **Published snapshots are immutable.** Only `headline`, `featured_deliverable_ids` (the source of truth for featured visuals) and the internal notes can change. Triggers enforce this.
7. **Alias mask.**
   - It is on by default (`workspace_settings.default_mask_aliases`).
   - On screen, a masked real name is never rendered: not in text, not in a `title` tooltip.
   - In print, `maskPayloadNames()` strips names server-side, so they are not in the HTML or the PDF text layer.
   - The mask is a screen-share aid, not an access boundary, so Live and snapshot pages still carry names in the RSC payload. This is what lets `A` unmask instantly.
8. **Images.**
   - They are redacted on a canvas in the browser: an 18 px pixel block, or a solid mask.
   - They are encoded as WebP (at most 1920 px wide) **before** upload to the private bucket, at `{workstream_id}/{uuid}.webp`.
   - URLs are signed for 15 minutes, after an RLS check, and refresh once when they expire.

---

## 5. Completed tasks (commit → what and why)

| Commit | Task | Key details |
|---|---|---|
| `d1032a7` | DB live verification | First real run of migrations 0001–0003 and the seed. pgTAP wrapping added. **Migration 0004:** Supabase default privileges let `anon` EXECUTE every public function, so they were revoked |
| `7559027` | 1 Scaffold | Headers and CSP (`buildSecurityHeaders`), middleware, Supabase clients, types |
| `11107d4` | 4 Seed / bootstrap | `scripts/bootstrap-admin.ts`. Config fix: `[auth.email] enable_signup=false` disabled password login altogether |
| `f2a6e57` | 5 Domain | Bangkok ISO weeks (W53-safe), diff, alias mask, glossary, Zod. `z.guid()` is used because seed UUIDs are not RFC-versioned |
| `77b0b99` | 6 Design system | Tokens copied verbatim from the spec. AppShell (rail is unmounted in Meeting Mode). Pause notice |
| `b8ef6be` | 7 Auth / APIs / actions | Login + TOTP, anti-prefetch accept-invite, admin APIs (ban on deactivate), signed URLs, 20 server actions |
| `cf6e7d4` | 8 Deliverables | Quick Redact canvas, Before/After slider, gallery. **Migration 0005:** the upload policy resolved `name` to `workstreams.name`, so nobody could upload |
| `3142a28` | 9 Routine / Cycle | 12-week strip, routine tab, template drawer, 7-stage matrix, clone next quarter. Closed cycles are read-only |
| `22d8ed8` | 10 Blockers / comments | Follow-up flag disabled on internal comments; action item ↔ comment resolve loop |
| `8c291f4` | 11 Settings / account | Team panel, one-time copy modal, TOTP enroll/verify/disable, runbook. Sign-out is now client-side (a CSP `form-action` issue on http) |
| `bd98cc0` | **Fix** | Partial updates injected Zod defaults: a reorder wiped workstream fields, and a task/issue status change **reset visibility to leadership_visible** (an internal-data leak). Create and update schemas are now separate |
| `4bf32fe` | 13 Workstreams | Portfolio, tabs from `enabled_modules`, Backlog split, issues with a resolve note, settings modal |
| `33e076a` | 12 Weekly Review | **Migration 0006** `live_weekly_preview()`, landing logic, week selector, health grid, diff, draft/publish controls |
| `5e15e50` | 14 Meeting Mode | Server veil through a cookie, bar and dock, M/A/V/Esc/arrow keys, projector zoom 1.18 |
| `c9e2c8b` | 15 Print PDF | `(print)` route group, A4 landscape CSS, server-side name masking |
| `c2c1710` | 16 E2E + audit | Playwright suite (7 tests), static audit. Fix: an `<img>` that errored before hydration never refreshed, so it now renders after mount |

### Deliberate deviations from the plan text

| Plan said | Implemented | Why |
|---|---|---|
| Migration files named `0001_schema_and_triggers.sql` etc. | Kept the existing `20261221000001..3` files and added `0004..0006` | Never rewrite migrations that already exist; changes go in new files |
| Hand-written row types in `src/types/database.ts` | Rows are derived from `supabase.generated.ts` and narrowed to the enums | Types cannot drift from the DB |
| Drag-handle reordering on `/workstreams` | Up/down buttons | Keyboard accessible and reliable. Ask the user if drag is wanted |
| Print route at `src/app/(app)/weekly/[weekKey]/print` | `src/app/(print)/weekly/[weekKey]/print` (same URL) | No app shell around the printed brief |
| Projector type scale given as per-element sizes | One `zoom: 1.18` on `main` in Meeting Mode | Proportional and simple. Works in Chrome/Edge, and in Firefox 126+ |
| Component props in the plan's test snippets (e.g. `WeeklyReviewView mode="snapshot" internalNotes=…`) | Tests adapted to the real props (`mode: 'live'\|'draft'\|'published'`, merged `payload`, `snapshot.internal_notes`) | Same assertions, real interfaces |

---

## 6. Testing — results and how to run

**Last full gate run (all green):**
- **SQL:** 5 files pass (`rls_and_triggers`, `rpcs`, `function_privileges`, `storage_upload`, `live_preview`).
- **Vitest:** 17 files, 100 tests, including `static-audit.test.ts`.
- **Others:** `tsc` 0 errors, `eslint --max-warnings 0`, `next build` OK.
- **Playwright:** 7/7 in about 1.1 minutes.

Commands, from the repo root, with Docker running:

```bash
npx supabase start -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,realtime,postgres-meta,supavisor
```

```bash
npx supabase test db && npm test && npm run typecheck && npx eslint . --max-warnings 0 && npm run build
```

```bash
npx playwright test --trace off
```

Notes on the E2E run:
- `globalSetup` runs `supabase db reset` and bootstraps `owner@cadence.local` / `local-dev-password-1` (local only).
- Set `E2E_SKIP_RESET=1` to reuse the current DB. Tests that publish will then fail once the week is already published.
- `.env.local` must point at the local stack. Get the values from `npx supabase status -o json`. `NEXT_PUBLIC_APP_URL=http://localhost:3000`.

---

## 7. Known issues & limitations

1. **Docker in the cloud session can die** when the container restarts. Restart it with `dockerd &`, then `npx supabase start …`. Local data survives.
2. **Entering Meeting Mode does one full page reload, on purpose.** A soft refresh would leave the first page's RSC `<script>` data, including internal rows, in the DOM. Leaving Meeting Mode only refreshes.
3. **Real distributor names are in the RSC payload on screen pages** while masked (see §4.7). Print strips them. If the user wants names gone from screen pages too, the mask toggle must become server-driven (a reload or refetch on `A`).
4. **Image refresh is wired on Deliverables and Weekly only.** RF-5 refresh-on-expiry works anywhere `SignedDeliverableImage` is used. The 15-minute TTL is not configurable.
5. **Generated types file is unformatted.** `supabase gen types` warns about this. It is excluded from lint.
6. **No CI workflow yet.** Every check was run manually in the cloud container.
7. **Unverified in a real cloud project:** Supabase cloud `generateLink` and MFA behaviour, the Vercel nonce CSP over HTTPS, and `upgrade-insecure-requests` behaviour. All were tested locally over http only.
8. **Comments are not on every target yet.** They exist on workstreams (Overview tab) and snapshots (Weekly Review). Comments on single tasks, issues and deliverables are supported by the DB and `CommentsThread`, but no UI mounts them.
9. **Not built (spec mentions, no plan task):**
   - A "show Internal" toggle in Executive View for admin/editor.
   - A star toggle for featured items in Operational View. Featured picks are edited in the draft/published notes modal instead.
   - A meeting-day reminder pill on or after `weekly_meeting_day`.

---

## 8. Gotchas for whoever continues (learned the hard way)

- **Constants and `'use client'`:** never import a *value* from a `'use client'` module into server code. It arrives as a client reference, not the value. The Meeting cookie name lives in `src/lib/meeting-cookie.ts` for this reason.
- **Update schemas:** any new update schema must be `.partial()` of a field set **without** `.default()` (see `schemas.ts` `taskFields`, `issueFields`, …). Otherwise defaults overwrite columns the caller never sent.
- **Storage RLS:** inside a subquery, qualify `objects.name`. Bare `name` binds to the subquery table. Directly deleting rows in `storage.objects` needs `storage.allow_delete_query=true` (the Storage API sets it).
- **New public SQL functions:** `REVOKE ... FROM PUBLIC, anon`, then `GRANT ... TO authenticated`. Update `supabase/tests/function_privileges.test.sql`, which lists the allowed API functions exactly.
- **CSP:** pages must stay dynamic (the root layout awaits `headers()`). Avoid native `<form action>` POSTs; use client handlers or server actions.
- **Hydration:** render `<img>` that relies on `onError` only after mount (see `SignedDeliverableImage`).
- **AppShell:** keep `MeetingHotkeys` and `MeetingModeServerSync` mounted at one stable position. Remounting breaks the sync.

---

## 9. Remaining work (suggested order)

1. **Review and merge.** Open a PR from `claude/great-planck-t8qu5v` to `main` (17 commits) once the user agrees.
2. **Production setup.** Follow `docs/deployment-runbook.md` (the user does the account steps):
   - Create the Supabase project (Singapore).
   - Set Auth to Option A.
   - Run `supabase link`, then `supabase db push` (migrations 0001–0006).
   - Run `bootstrap-admin.ts`, **then** run `seed.sql` in the SQL editor.
   - Import the project into Vercel and set the 4 env vars (service key never `NEXT_PUBLIC_`).
3. **Smoke test production:**
   - Headers on `/login`.
   - Invite via Teams, including the Safe Links prefetch.
   - TOTP for the admin.
   - Prepare and publish one week.
   - Print a PDF.
4. **Optional CI:** a GitHub Actions workflow running `supabase start`, `supabase test db` and `npm test`/`typecheck`/`lint`/`build`, plus Playwright.
5. **Optional features from §7.8–9,** only if the user asks.

---

## 10. Starter prompt for the next session

```text
อ่าน HANDOFF.md ใน repo lovedeveloperart/Weekly_Report_Update_dashboard (branch claude/great-planck-t8qu5v) ก่อนเลย
แล้วสื่อสารกับฉันเป็นภาษาไทย. Build ครบ Task 1–16 และ gate ผ่านหมดแล้ว.
งานถัดไป: [เลือก: เปิด PR เข้า main / ช่วยตั้ง Supabase + Vercel production ตาม docs/deployment-runbook.md / เพิ่ม CI / ฟีเจอร์ใน §7].
ยึด Locked decisions ใน §4 และ Gotchas ใน §8 ทุกข้อ ห้ามแก้ migration เดิม ให้เพิ่มไฟล์ใหม่แทน.
```
