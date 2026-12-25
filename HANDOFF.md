# Cadence — Agent Handoff Brief (Ready for Claude)

> **อัปเดต 2026-12-25 — อ่านก่อน**
> - Build ครบ Task 1–16 แล้ว สถานะล่าสุดและงานค้างอยู่ที่ `docs/STATUS.md` วิธี deploy อยู่ที่ `docs/deployment-runbook.md`
> - ส่วนที่ล้าสมัยในไฟล์นี้: ข้อ 4, 5, 6 (เขียนก่อนเริ่ม build) ส่วน **Locked User Decisions ในข้อ 2 ยังใช้อยู่**
> - branch `claude/great-planck-t8qu5v` เป็นแอปอีกชุดที่ build แยกกัน ห้าม merge รวมกับชุดนี้
> - ห้ามแก้ migration เดิม ให้เพิ่มไฟล์ใหม่แทน

- **Date**: 2026-12-21
- **Project**: **Cadence** — Internal Team Work-Tracking & Weekly Executive Review Dashboard
- **User Language**: **Communicate with the user in Thai** (natural Thai + English technical terms). App UI is **Thai + English hybrid** (zero emojis).
- **GitHub Repository**: `https://github.com/lovedeveloperart/Weekly_Report_Update_dashboard.git` (branch `main`, local author `lovedeveloperart <artpeerapon3@gmail.com>`)
- **Active Code Workspace (OUTSIDE OneDrive)**: `D:\dev\cadence`
  - **CRITICAL Windows OneDrive Rule**: Keep all `npm install`, `node_modules/`, `.next/`, `next build`, and `.env.local` strictly inside **`D:\dev\cadence`** (or another non-OneDrive path). Do **NOT** install packages or build inside `d:\OneDrive - Benchachinda Group\follow up by week task` (that folder is only the earlier docs-only clone; OneDrive causes file locks on `node_modules/` & `.next/`).

---

## 1. Project Summary

A small internal data/analytics team (**Project Owner** + **Business Analyst**) manages 4 concurrent dashboards and currently prepares manual weekly presentation slides for their **Manager** (operational detail) and **Head of Procurement** (high-level readiness). **Cadence** replaces weekly slides with a calm, editorial, boardroom-grade web application tracking:
1. **Procurement Dashboard** (`active`) — SAP PO → SQL daily pipeline, Star Schema/Vendor Dim, plus **Weekly Routine Log** (5-step Thai vendor-name cleaning checklist + 12-week consistency strip).
2. **Partnership Dashboard** (`active`) — Quarterly/annual partner rebate cycle across 10+ distributors via **7-Stage Periodic Cycle Matrix** + non-financial Reconciliation (`not_checked | matched | mismatch`) + **Alias Mask** (`DIST-01`..`DIST-10`).
3. **IT Asset Data Dashboard** (`maintenance`) — 10+ years of IT hardware/software ownership history.
4. **Sub-contract Dashboard** (`active`) — Construction subcontracting dashboard currently in development.

---

## 2. Locked User Decisions (Approved — Do NOT Reopen)

1. **Architecture & Budget**: **Approach 1 — Next.js 15+ (App Router, TypeScript, Tailwind CSS v4) + Supabase Free Tier (PostgreSQL 15+, Auth, Private Storage, RLS) + Vercel Hobby**. Strictly **$0/month**, zero credit card, strictly **2 cloud accounts** (Vercel + Supabase), zero corporate IT / Entra ID / SAP / Power BI API integration.
2. **ZERO Financial / Baht Data (Hard Invariant)**: Never store or display baht amounts, PO values, sales totals, rebate percentages, or currency figures anywhere in the schema, JSONB, seed data, UI, or PDF exports. Exact baht math stays exclusively in the owner's company Excel files.
3. **Auth & Invite = Option A (LOCKED — Option B Rejected)**:
   - Invite-only **Email + Password (`>= 12` chars) + optional native Supabase TOTP 2FA ONLY**.
   - Public sign-up **OFF**. Zero custom SMTP, **NO Magic Link**, **NO Email OTP** (do NOT implement `signInWithOtp` or `inviteUserByEmail`).
   - Admin invites/resets users from `/settings` via `/api/admin/users/*` using `supabaseAdmin.auth.admin.generateLink()` returning an **anti-prefetch safe** app link (`/auth/accept-invite?token_hash=<hashed_token>&type=invite|recovery`) copied manually into Teams/LINE. `GET /auth/accept-invite` renders an inert confirmation button (zero token verification on `GET` so Teams/LINE preview bots & Microsoft Defender Safe Links never burn single-use tokens).
4. **Viewer Mid-Week Landing = Option A (LOCKED — Option B Rejected)**:
   - `workspace_settings.viewer_default_landing` is locked via `CHECK (= 'latest_published')`.
   - Viewers (**Manager**: default `operational`; **Head of Procurement**: default `executive`) land on the **Latest Published Weekly Snapshot** on `/weekly`, with a 1-click **`Live · สัปดาห์นี้`** tab showing strictly `leadership_visible` live progress (falling back to `Live` only when zero snapshots are published). `admin` / `editor` always land on `Live`.
5. **Visibility, Snapshots & Carry-Over Rules**:
   - All ISO Mon–Sun weeks (`IYYY-"W"IW`), cutoffs, and `age_days` use **`Asia/Bangkok` (`UTC+07:00`)**.
   - `tasks.status` separates `backlog` (future roadmap — never appears in Weekly Diff, never increments `carry_over_count`) from active committed work (`todo | in_progress | blocked | done`).
   - Delta capture (`captured_in_snapshot_id` + Bangkok `cutoff_at`) ensures Friday-evening completions after a mid-week publish are never dropped, and late Monday previous-week drafts cap at Sunday `23:59:59.999+07`.
   - `carry_over_count` increments ONLY on `todo | in_progress | blocked` tasks (`created_at <= cutoff_at`) and `open | in_progress` issues (`opened_at <= cutoff_at`) across `active` & `maintenance` workstreams (never `backlog`, `done`, `resolved`, or `archived`), guarded by `last_carried_week_key`.
   - `weekly_snapshots.leadership_payload` (`schema_version: 1`) freezes complete `leadership_visible` operational + executive detail (including BOTH `display_name` and `alias_code` for Partnership rows); `snapshot_internal_notes` (separate table, zero `viewer` RLS) stores editable `notes` + frozen `internal_payload`.
   - Published snapshots stay `status = 'published'` permanently (triggers lock `leadership_payload` & `internal_payload` and block `DELETE`); post-publish edits allow ONLY `headline`, `featured_deliverable_ids` (rendering source of truth for snapshot featured visuals), `snapshot_internal_notes.notes`, and appending `action_items`/`comments`.
   - **Meeting Mode** hard-unmounts ALL `team_internal` records and `snapshot_internal_notes` even when `admin`/`editor` previews a `draft`. **Print-to-PDF** (`/weekly/[weekKey]/print`) always strips internal data and omits `display_name` from HTML when `maskAliases=true`.
   - **Private Storage & Client-Side Redaction**: Bucket `deliverables` (`public = false`, max 5 MB, `image/webp`/`image/png` ONLY — SVG blocked), path `{workstream_id}/{uuid}.webp`, zero direct `viewer` Storage `SELECT`, server-side RLS-checked 15-min Signed URLs (`POST /api/deliverables/signed-urls`, `Cache-Control: private, no-store`), irreversible HTML5 Canvas blur/solid-mask + `<= 1920px` WebP compression BEFORE upload.
6. **Editorial Non-AI Visual Craft**:
   - Warm Neutral Light Mode (`#F8F7F4` canvas, `#FFFFFF` surface, `#F2F0EB` subtle, `1px solid #E6E3DC` border, `#1E3A5F` Deep Forest Slate accent, botanical `#15803D` / ochre `#B45309` / brick `#B91C1C` semantic tones).
   - **Zero** purple/neon gradients, **zero** glassmorphism (`backdrop-filter: blur`), **zero** decorative sparklines/pie charts, **zero** emoji icons (Lucide React `strokeWidth={1.5}` only).
   - Fonts: `IBM Plex Sans` + `IBM Plex Sans Thai` + `IBM Plex Mono` (`next/font/google`), `tabular-nums`, Thai line-height `>= 1.35` headings / `>= 1.45` controls & tables (`py-[2px]` on truncated cells), zero positive `letter-spacing` on Thai.

---

## 3. Completed & QA-Audited Deliverables (Already Committed on `main`)

### Approved Design Specifications (`docs/superpowers/specs/`)
- `docs/superpowers/specs/2026-12-21-weekly-work-tracker-design.md` — Master Design Spec (User Approved)
- `docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md` — Complete 15-table DDL, 9 triggers, RLS matrix, Private Storage, 4 RPCs, Auth Option A, Security Headers, `T-01`..`T-17`
- `docs/superpowers/specs/2026-12-21-editorial-design-system.md` — Tailwind v4 `@theme` tokens, Anti-AI Charter, screen wireframes, Quick Redact Canvas, Print PDF `@media print`
- `docs/superpowers/specs/2026-12-21-workflows-and-seed-spec.md` — State machines, seed data spec, Thai+English zero-emoji microcopy glossary, ownership map

### QA-Approved Implementation Plan (`docs/superpowers/plans/`)
- `docs/superpowers/plans/2026-12-21-cadence-implementation-plan.md` — 16 TDD tasks across Waves `0 → 1A → 1B → 2 → 3 → 4 → 5`, with all 5 Review Focus failure modes (`RF-1`..`RF-5`) and `T-01`..`T-17` pinned.

### QA-Audited PostgreSQL Migrations, Seed & SQL Tests (`supabase/`)
*(Tasks 2, 3, and the SQL portion of Task 4 are already written and passed deep static QA security audit!)*
- `supabase/migrations/20261221000001_initial_schema.sql` — 15 tables, CHECK constraints, indexes, `current_user_role()` (`is_active = true`), locked `viewer_default_landing = 'latest_published'`, `comments_followup_visibility_chk`, zero financial columns, all 9 domain triggers.
- `supabase/migrations/20261221000002_rls_and_storage.sql` — 15-table RLS + `REVOKE ALL FROM anon`, `get_team_roster()`, `can_viewer_access_target()`, fail-closed `is_deliverable_object_captured()`, private `deliverables` bucket + split `admin`/`editor` Storage `DELETE` RLS.
- `supabase/migrations/20261221000003_rpcs.sql` — `_build_visibility_payload`, `_build_snapshot_payloads`, `prepare_weekly_draft`, `publish_weekly_snapshot`, `clone_cycle`, and `SECURITY INVOKER` `ensure_weekly_routine_run`.
- `supabase/seed.sql` — Idempotent, strictly non-confidential starter seed (dynamic Bangkok ISO weeks, singleton `workspace_settings`, 4 workstreams, 11 milestones, 18 tasks with `backlog`/`team_internal`/`last_carried_week_key`, 4 issues, Procurement 5-step template + 4 runs, Partnership `Q4 2026` 7-stage cycle `DIST-01`..`DIST-10`, starter `prev_week` published snapshot + isolated internal notes + 2 open action items, 0 deliverables).
- `supabase/tests/rls_and_triggers.test.sql` & `supabase/tests/rpcs.test.sql` — Transaction-rolled-back SQL tests covering `T-01`..`T-15`, `RF-3`, `RF-4`, and Locked Decision #2.

**Notable Security & SQL Bugs Already Caught & Fixed During QA Audit**:
1. Fixed PostgreSQL three-valued logic `NULL NOT IN (...)` bypass across all 4 RPCs (`COALESCE(public.current_user_role(), '')`), `trg_profiles_security_guard` (`IS DISTINCT FROM 'admin'`), and `trg_comments_guard` (`IS NULL`) so deactivated users (`is_active = false`, live JWT) are strictly blocked (`42501`).
2. Made `trg_tasks_sync_milestone()` `SECURITY DEFINER SET search_path = public, pg_temp` so authenticated `admin`/`editor` task writes can call revoked `recompute_milestone_progress()`.
3. Fixed stale `request.jwt.claim.sub` / `request.jwt.claims` reset in SQL test suites.
4. Hardened `is_deliverable_object_captured()` fail-closed (`ELSE true`) for non-team roles, guarded `featured_deliverable_ids` against `ARRAY[NULL::uuid]`, and rejected inactive `routine_templates` in `ensure_weekly_routine_run`.

---

## 4. Environment Blocker & Honest Verification Status

- **Installed on this Windows machine**: `git 2.56.0`, `python 3.13`, `winget`.
- **NOT yet installed**: `node.exe`, `npm`, `docker`, `psql`, `supabase` CLI (none found in `PATH`, Program Files, AppData, Downloads, or Desktop).
- **Honest Verification Status**: All 6 SQL files in `supabase/` passed thorough **static QA audit**, but **live PostgreSQL execution** of migrations + `seed.sql` + `supabase/tests/*.test.sql` has **NOT run yet** (pending Node.js / Supabase CLI or linking the user's free Supabase project).

---

## 5. Immediate Next Steps for Claude

1. **Unblock Node.js v22 LTS** (ask user to confirm one of two options in Thai):
   - **Fastest (zero admin rights)**: Download & extract official Node.js v22 LTS Windows portable `.zip` into `D:\dev\tools\node` and prepend to `PATH`.
   - **Or System Install**: User installs Node.js v22 LTS from `https://nodejs.org/` or runs `winget install OpenJS.NodeJS.LTS`.
2. **Read the Implementation Plan** (`D:\dev\cadence\docs\superpowers\plans\2026-12-21-cadence-implementation-plan.md`) and execute strictly inside **`D:\dev\cadence`**:
   - **Wave 0 — Task 1**: Scaffold Next.js 15 App Router + TypeScript + Tailwind v4, `next.config.ts`, `src/app/robots.ts`, `src/lib/security/headers.ts`, `src/middleware.ts`, `src/lib/supabase/{client,server,admin}.ts`, `src/types/database.ts`, `.env.example`, Vitest (`jsdom`) + Playwright configs, and `tests/unit/security-headers.test.ts` (`T-16`). *(Note: Tasks 2 & 3 SQL migrations already exist as `supabase/migrations/20261221000001..0003.sql` — do NOT recreate `0001..0003` duplicates!)*
   - **Wave 1A — Task 4 (remainder) & Task 5**: Write `scripts/bootstrap-admin.ts` + `tests/unit/seed-integrity.test.ts` (keeping existing `supabase/seed.sql`), then implement all pure domain logic (`iso-week.ts`, `carry-over.ts`, `weekly-diff.ts`, `snapshot-projection.ts`, `alias-mask.ts`, `cycle-summary.ts`, `glossary.ts`, `schemas.ts`) + unit tests.
   - **Wave 1B — Tasks 6 & 7**: Editorial Design System (`globals.css`, `IBM Plex Sans Thai`, primitives, `AppShell`, `MeetingModeProvider`) + Option A Auth (`/login`, `/auth/accept-invite`, `AcceptInviteCard`, `signAuthorizedDeliverablePaths`, `/api/admin/*`, `/api/deliverables/signed-urls`, Server Actions).
   - **Waves 2 → 3 → 4 → 5 — Tasks 8–16**: Leaf modules (Deliverables/Quick Redact Canvas, Procurement Routine + Partnership 7-stage Cycle Matrix, Blockers + internal-safe Comments, Admin Settings + `/account` TOTP 2FA + `docs/deployment-runbook.md`) → Composite pages (Weekly Review + Workstreams Detail) → Meeting Mode Draft privacy veil + A4 Landscape Print PDF → Full `T-01`..`T-17` + `RF-1`..`RF-5` E2E, Anti-AI static audit, live Postgres test run once linked to Supabase, and `typecheck`/`lint`/`build` sign-off.
3. **Push milestones cleanly to `origin/main`** so GitHub stays up to date.

---

## 6. Ready-to-Paste Starter Prompt for New Claude Session

```text
ช่วยอ่านไฟล์ D:\dev\cadence\HANDOFF.md และ D:\dev\cadence\docs\superpowers\plans\2026-12-21-cadence-implementation-plan.md ก่อนเลยครับ (สื่อสารเป็นภาษาไทย)

ตอนนี้ Design Spec ทั้ง 4 ฉบับ, Implementation Plan (16 TDD Tasks), SQL Migrations (20261221000001..0003), seed.sql และ SQL Tests ผ่าน QA Audit และ push ขึ้น GitHub origin/main เรียบร้อยแล้วที่ D:\dev\cadence (ห้ามติดตั้ง node_modules ในโฟลเดอร์ OneDrive)

ขั้นตอนถัดไป:
1. ช่วยเช็ก Node.js v22 บนเครื่อง (ถ้ายังไม่มี ให้เสนอทางติดตั้งแบบ portable zip ลง D:\dev\tools\node หรือให้ผมติดตั้งเอง)
2. เมื่อ Node.js พร้อมแล้ว เริ่มทำ Phase 2 Build ใน D:\dev\cadence ตั้งแต่ Wave 0 Task 1 (Next.js 15 scaffold, security headers, Supabase SSR, types, Vitest/Playwright) แล้วไล่ต่อตาม Plan ทีละ Wave (Wave 1A Task 4 remainder & Task 5 -> Wave 1B -> Wave 2 -> Wave 3 -> Wave 4 -> Wave 5) โดยยึด Global Constraints และ Review Focus RF-1..RF-5 ทุกข้อครับ
```
