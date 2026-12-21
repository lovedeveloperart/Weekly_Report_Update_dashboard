# Cadence Weekly Work-Tracking Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Cadence**, an invite-only, zero-cost ($0/month) internal weekly work-tracking and executive review web application replacing manual weekly slides for a Thai procurement/data team (`Owner + BA`, `Manager`, and `Head of Procurement`) across 4 modular dashboard workstreams.

**Architecture:** Full-stack Next.js App Router (TypeScript, Tailwind CSS v4) deployed on Vercel Hobby, backed by Supabase Free Tier (PostgreSQL 15+ with 15-table Row-Level Security, atomic PL/pgSQL RPCs, Email+Password+TOTP Auth, and Private Storage with server-side 15-minute Signed URLs). All visibility isolation (`team_internal` vs `leadership_visible`, `draft` vs `published`, isolated `snapshot_internal_notes`) is enforced at PostgreSQL RLS and reinforced in Meeting Mode and Print-to-PDF; all screenshot redaction and WebP compression execute client-side on HTML5 Canvas before upload.

**Tech Stack:** Next.js 15+ (App Router, TypeScript), React 19, Tailwind CSS v4 (`@theme`), Lucide React (`1.5px` stroke), `@supabase/ssr`, `@supabase/supabase-js`, Zod, `date-fns` + `@date-fns/tz` (`Asia/Bangkok`), Vitest + `@vitejs/plugin-react` + React Testing Library (`jsdom`), Playwright, Supabase CLI (`pgTAP` / SQL tests).

**Spec:**
- Master Design Spec: [2026-12-21-weekly-work-tracker-design.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-weekly-work-tracker-design.md)
- PostgreSQL Schema, RLS, RPCs & Security Blueprint: [2026-12-21-db-rls-security-blueprint.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md)
- Editorial Design System & UI/UX Blueprint: [2026-12-21-editorial-design-system.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-editorial-design-system.md)
- Workflows, Seed Data, Microcopy & Phase 2 Plan: [2026-12-21-workflows-and-seed-spec.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-workflows-and-seed-spec.md)

## Global Constraints

- **Zero Financial / Baht Data:** No table, JSONB payload, seed row, UI column, or Print PDF section may store or display baht amounts, PO values, sales totals, rebate percentages, or currency figures. Partnership tracks 7 stages + `reconciliation_status` (`not_checked | matched | mismatch`) + qualitative `variance_note` only.
- **$0/Month & Strictly 2 Cloud Accounts:** Vercel Hobby + Supabase Free Tier ONLY (no credit card, no external SMTP vendor, no paid PDF/storage service, zero corporate IT / Entra ID / SAP / Power BI API integration).
- **Locked Auth (Option A ONLY):** Invite-only Email + Password (`>= 12` chars) + optional native Supabase TOTP 2FA ONLY. Public sign-up OFF. Zero custom SMTP, NO Magic Link, NO Email OTP (`Option B` explicitly rejected). Admin generates anti-prefetch one-time links (`/auth/accept-invite?token_hash=<hashed_token>&type=invite|recovery`) in `/settings` and copies manually via Teams/LINE.
- **Locked Viewer Mid-Week Landing (Option A ONLY):** `workspace_settings.viewer_default_landing` is locked via `CHECK (viewer_default_landing = 'latest_published')`. Viewers (`manager` default `operational`, `head_of_procurement` default `executive`) land on the Latest Published Snapshot on `/weekly` with a 1-click `Live · สัปดาห์นี้` tab (`leadership_visible` only) and cold-start fallback to `Live` only when zero snapshots exist (`Option B` rejected). `admin`/`editor` always land on `Live`.
- **15-Table RLS & Privacy Perimeter:** RLS enabled (default deny) on all 15 tables; `anon` has zero access; `current_user_role()` enforces `profiles.is_active = true`; `get_team_roster()` hides colleague emails from `viewer` (viewer live views MUST resolve colleague names via `get_team_roster()`, never direct `profiles` joins); `can_viewer_access_target()` guards polymorphic comments; `comments_followup_visibility_chk` + `trg_action_items_lifecycle()` prevent `team_internal` comments leaking into `action_items`; `snapshot_internal_notes` has zero `viewer` access and blocks `DELETE`/`internal_payload` mutation once parent snapshot is `published`.
- **Private Storage & Client-Side Redaction:** Bucket `deliverables` (`public = false`, max 5 MB, `image/webp` and `image/png` ONLY — SVG forbidden), object path `{workstream_id}/{uuid}.webp` (or `.png`). Zero direct `viewer` Storage `SELECT`; `editor` `DELETE` blocked on captured/published objects (`is_deliverable_object_captured()`). Client-side HTML5 Canvas pixelation/solid-mask redaction + `<= 1920px` WebP compression MUST execute before upload. Server mints 15-minute Signed URLs via `POST /api/deliverables/signed-urls` (`Cache-Control: private, no-store`) only after RLS check.
- **Editorial Non-AI Visual Craft & Thai Typography:** Warm Neutral Light Mode (`#F8F7F4` canvas, `#FFFFFF` surface, `#F2F0EB` subtle, `1px solid #E6E3DC` border, `#1E3A5F` Deep Forest Slate accent, botanical `#15803D` / ochre `#B45309` / brick `#B91C1C` semantic tones). Zero purple/neon gradients, zero glassmorphism (`backdrop-filter: blur`), zero decorative sparklines/pie charts, **zero emoji icons** (Lucide React `strokeWidth={1.5}` only). Fonts: `IBM Plex Sans` + `IBM Plex Sans Thai` + `IBM Plex Mono` (`next/font/google`), `tabular-nums`, Thai line-height `>= 1.35` headings / `>= 1.45` controls & tables / `>= 1.60` prose, zero positive `letter-spacing` on Thai text, WCAG AA text ink (`#6B655E` tertiary minimum; `#8A847C` non-text only).
- **Timezone & ISO Week Rules:** All ISO Monday–Sunday weeks (`IYYY-"W"IW`), cutoff windows, and `age_days` calculations use **`Asia/Bangkok` (`UTC+07:00`)**.
- **Canonical Enums (Exact Strings):** `tasks.status` = `backlog | todo | in_progress | blocked | done` (`backlog` never appears in Weekly Diff and never carries over); `workstreams.status` = `active | maintenance | archived` (carry-over applies to `active` & `maintenance`, never `archived`).
- **Windows OneDrive Dev Hygiene:** Do NOT run `npm install` or `next build` inside `d:\OneDrive - Benchachinda Group\follow up by week task` (OneDrive locks `node_modules/` and `.next/`). Phase 2 execution MUST clone/work in a non-OneDrive local path (e.g., `D:\dev\cadence`), keep `.env.local` strictly local, and push via GitHub `origin/main`.

## Review Focus

1. **RF-1 — Corporate M365 Safe Links / Teams / LINE Prefetch on Invite & Reset Links:** Automatic `GET`/`HEAD` requests hitting `/auth/accept-invite?token_hash=...&type=invite|recovery` must perform zero Supabase verification and leave the token unconsumed until an explicit human button click calls `verifyOtp`, strips `token_hash` from the URL via `history.replaceState`, and enforces a `>= 12`-char password *(pinned in Task 7 & Task 16)*.
2. **RF-2 — Thai Diacritic Clipping & Overflow in Dense Tables & A4 Landscape Print PDF:** Multi-tier Thai words (`ผู้จัดจำหน่าย`, `สัปดาห์นี้`, `ความคืบหน้า`) and long unbroken Thai `variance_note` strings must keep `line-height >= 1.45`, `py-[2px]` on truncated single-line cells, zero positive `letter-spacing` on Thai, and clean `thead` repetition / `break-inside: avoid` across A4 Landscape pages *(pinned in Task 6 & Task 15)*.
3. **RF-3 — Friday-Evening Post-Publish Completions, Late Previous-Week Drafts & Idempotent Double-Publish:** A task completed Friday 19:00 BKK after a Friday 16:00 W51 publish must carry into W52's completed delta (never dropped); preparing W51 late on Monday W52 must cap `cutoff_at` at W51 Sunday `23:59:59.999+07` so Monday W52 tasks neither capture into W51 nor get carried over by W51; re-calling `publish_weekly_snapshot` must reject idempotently without double-incrementing `carry_over_count` *(pinned in Task 3 & Task 5)*.
4. **RF-4 — Internal Note, Draft, Follow-up Comment & Distributor Alias Leakage in Meeting Mode & Print PDF:** Even when an `admin`/`editor` previews a `draft` in Meeting Mode or opens `/weekly/[weekKey]/print`, all `team_internal` records and `snapshot_internal_notes` must be absent from rendered DOM/HTML; `is_followup_flag = true` on a `team_internal` comment must be blocked at DB + UI; and `maskAliases = true` must omit `display_name` from visible DOM, hover tooltips/`title`, and Print PDF HTML text layer *(pinned in Task 2, Task 10, Task 14, & Task 15)*.
5. **RF-5 — Expired 15-Minute Signed URLs During Long Meetings & Supabase 7-Day Inactivity Pause:** If an `<img>` Signed URL expires (`403`/`400`) mid-meeting, the client image component must silently refresh once via `POST /api/deliverables/signed-urls` (and render `"ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว"` if purged), while a Supabase 7-day pause timeout must render the warm-neutral Owner Resume notice instead of an unhandled 500 stack trace *(pinned in Task 6 & Task 8)*.

---

## File Structure & Parallel Swarm Ownership Map

Waves are ordered strictly bottom-up (Foundation → Core → Leaf Modules → Composite Pages → Presentation/Print → E2E Sign-Off) so **zero files overlap and zero cross-agent imports race within any parallel wave**.

| Wave | Task | Owner | Exclusive Files Owned |
|---|---|---|---|
| **Wave 0** *(Gate)* | Task 1 | `@spec-architect` | `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`, `src/app/robots.ts`, `src/lib/security/headers.ts`, `src/middleware.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`, `src/types/database.ts`, `tests/unit/security-headers.test.ts` |
| **Wave 0** *(Gate)* | Task 2 | `@spec-architect` | `supabase/migrations/0001_schema_and_triggers.sql`, `supabase/migrations/0002_rls_and_storage.sql`, `supabase/tests/rls_and_triggers.test.sql` |
| **Wave 0** *(Gate)* | Task 3 | `@spec-architect` | `supabase/migrations/0003_rpcs.sql`, `supabase/tests/rpcs.test.sql` |
| **Wave 1A** *(Parallel — Pure Core)* | Task 4 | `@domain-planner` | `supabase/seed.sql`, `scripts/bootstrap-admin.ts`, `tests/unit/seed-integrity.test.ts` |
| **Wave 1A** *(Parallel — Pure Core)* | Task 5 | `@domain-planner` | `src/lib/domain/iso-week.ts`, `src/lib/domain/carry-over.ts`, `src/lib/domain/weekly-diff.ts`, `src/lib/domain/snapshot-projection.ts`, `src/lib/domain/alias-mask.ts`, `src/lib/domain/cycle-summary.ts`, `src/lib/domain/glossary.ts`, `src/lib/validation/schemas.ts`, `tests/unit/domain-logic.test.ts` |
| **Wave 1B** *(Parallel — After Wave 1A)* | Task 6 | `@ui-designer` | `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/components/ui/status-pill.tsx`, `src/components/ui/carry-over-badge.tsx`, `src/components/ui/blocker-age-pill.tsx`, `src/components/ui/editorial-card.tsx`, `src/components/ui/empty-state.tsx`, `src/components/ui/supabase-pause-notice.tsx`, `src/components/layout/app-shell.tsx`, `src/components/layout/meeting-mode-context.tsx`, `tests/unit/ui-primitives.test.tsx` |
| **Wave 1B** *(Parallel — After Wave 1A)* | Task 7 | `@spec-architect` | `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/auth/accept-invite/page.tsx`, `src/components/auth/accept-invite-card.tsx`, `src/lib/supabase/signed-urls.ts`, `src/app/api/admin/users/invite/route.ts`, `src/app/api/admin/users/[id]/reset-link/route.ts`, `src/app/api/admin/users/[id]/route.ts`, `src/app/api/admin/export-backup/route.ts`, `src/app/api/deliverables/signed-urls/route.ts`, `src/lib/actions/snapshots.ts`, `src/lib/actions/workstreams.ts`, `src/lib/actions/routines.ts`, `src/lib/actions/cycles.ts`, `src/lib/actions/comments-actions.ts`, `src/lib/actions/settings.ts`, `tests/integration/auth-and-apis.test.tsx` |
| **Wave 2** *(Parallel Leaf Modules)* | Task 8 | `@ui-designer` | `src/app/(app)/deliverables/page.tsx`, `src/components/deliverables/deliverables-gallery.tsx`, `src/components/deliverables/signed-deliverable-image.tsx`, `src/components/deliverables/quick-redact-modal.tsx`, `src/components/deliverables/redact-canvas-engine.ts`, `src/components/deliverables/before-after-slider.tsx`, `tests/unit/redact-and-signed-image.test.tsx` |
| **Wave 2** *(Parallel Leaf Modules)* | Task 9 | `@domain-planner` | `src/components/routines/weekly-routine-tab.tsx`, `src/components/routines/routine-consistency-strip.tsx`, `src/components/routines/routine-template-drawer.tsx`, `src/components/cycles/cycle-matrix-tab.tsx`, `src/components/cycles/clone-cycle-modal.tsx`, `tests/unit/routines-and-cycles.test.tsx` |
| **Wave 2** *(Parallel Leaf Modules)* | Task 10 | `@domain-planner` | `src/app/(app)/blockers/page.tsx`, `src/components/blockers/blockers-hub-view.tsx`, `src/components/comments/comments-thread.tsx`, `tests/unit/comments-followup.test.tsx` |
| **Wave 2** *(Parallel Leaf Modules)* | Task 11 | `@spec-architect` | `src/app/(app)/settings/page.tsx`, `src/app/(app)/account/page.tsx`, `src/components/settings/workspace-settings-form.tsx`, `src/components/settings/team-management-panel.tsx`, `src/components/settings/totp-mfa-card.tsx`, `docs/deployment-runbook.md`, `tests/unit/settings-admin.test.tsx` |
| **Wave 3** *(Parallel Composite Pages)* | Task 12 | `@ui-designer` | `src/app/(app)/weekly/page.tsx`, `src/app/(app)/weekly/[weekKey]/page.tsx`, `src/components/weekly/weekly-landing.ts`, `src/components/weekly/week-selector.tsx`, `src/components/weekly/weekly-review-view.tsx`, `src/components/weekly/workstream-health-grid.tsx`, `src/components/weekly/weekly-diff-columns.tsx`, `src/components/weekly/followup-banner.tsx`, `src/components/weekly/snapshot-draft-controls.tsx`, `tests/unit/weekly-review.test.tsx` |
| **Wave 3** *(Parallel Composite Pages)* | Task 13 | `@domain-planner` | `src/app/(app)/workstreams/page.tsx`, `src/app/(app)/workstreams/[slug]/page.tsx`, `src/components/workstreams/workstream-list.tsx`, `src/components/workstreams/workstream-tabs.tsx`, `src/components/workstreams/milestones-tasks-tab.tsx`, `src/components/workstreams/issues-blockers-tab.tsx`, `tests/unit/workstreams-tasks.test.tsx` |
| **Wave 4** *(Presentation & Print — `@ui-designer`)* | Task 14 | `@ui-designer` | `src/components/weekly/meeting-mode-bar.tsx`, `src/components/weekly/meeting-mode-dock.tsx`, modifies `src/components/weekly/weekly-review-view.tsx`, `tests/unit/meeting-mode-privacy.test.tsx` |
| **Wave 4** *(Presentation & Print — `@ui-designer`)* | Task 15 | `@ui-designer` | `src/app/(app)/weekly/[weekKey]/print/page.tsx`, `src/components/weekly/print-brief-layout.tsx`, `src/components/weekly/print-toolbar.tsx`, `tests/unit/print-brief.test.tsx` |
| **Wave 5** *(E2E & QA Sign-Off)* | Task 16 | `@spec-architect` + `@qa-verifier` | `tests/e2e/cadence-security-and-workflows.spec.ts` (`@qa-verifier` strictly read-only audit & execution) |

---

## Wave 0 — Foundation Gate (`@spec-architect`)

### Task 1: Project Scaffold, Security Headers, `robots.txt` & Supabase SSR Clients

**Owner:** `@spec-architect` (Wave 0)
**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`
- Create: `src/app/robots.ts`, `src/lib/security/headers.ts`, `src/middleware.ts`
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`, `src/types/database.ts`
- Test: `tests/unit/security-headers.test.ts`

**Interfaces:**
- Consumes: Env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only), `NEXT_PUBLIC_APP_URL`.
- Produces:
  - `buildSecurityHeaders(opts: { nonce: string; supabaseHost: string; isDev: boolean; noStore?: boolean }): Record<string, string>` & `isPublicRoute(pathname: string): boolean` in `src/lib/security/headers.ts`
  - `createBrowserSupabaseClient()` in `src/lib/supabase/client.ts`, `createServerSupabaseClient()` in `src/lib/supabase/server.ts`, `createAdminSupabaseClient()` in `src/lib/supabase/admin.ts` (asserts `typeof window === 'undefined'`)
  - All 15 table row interfaces, canonical enum unions (`TaskStatus`, `WorkstreamStatus`, `WorkstreamHealth`, `MilestoneStatus`, `IssueCategory`, `IssueSeverity`, `IssueStatus`, `DeliverableType`, `RoutineRunStatus`, `ReconciliationStatus`, `SnapshotStatus`, `ActionItemStatus`, `CommentTargetType`, `Visibility`, `UserRole`, `ViewerTier`, `ViewMode`), `SnapshotPayloadV1`, and `TeamRosterMember` in `src/types/database.ts`

- [ ] **Step 1: Initialize Next.js + Tailwind v4 + Vitest (`jsdom` + `@vitejs/plugin-react` + `@testing-library/react`) + Playwright in a non-OneDrive local clone (e.g., `D:\dev\cadence`)**

Configure `package.json` (`dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`), `tsconfig.json` (`@/*` -> `./src/*`), `vitest.config.ts` (`environment: 'jsdom'`, alias `@`), `playwright.config.ts`, `postcss.config.mjs`, `next.config.ts`, and `.env.example` (zero real secrets).

- [ ] **Step 2: Write the failing security headers, `robots.txt` & public route allowlist tests (`T-16`)**

```ts
// tests/unit/security-headers.test.ts
import { describe, it, expect } from 'vitest';
import robots from '@/app/robots';
import { buildSecurityHeaders, isPublicRoute } from '@/lib/security/headers';

describe('Security Headers, Robots & Public Route Allowlist (T-16)', () => {
  it('disallows all crawlers in robots.txt', () => {
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('builds strict production CSP and hardened headers with nonce', () => {
    const h = buildSecurityHeaders({
      nonce: 'abc123',
      supabaseHost: 'projref.supabase.co',
      isDev: false,
      noStore: true,
    });
    expect(h['X-Robots-Tag']).toBe('noindex, nofollow, noarchive, nosnippet');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Cache-Control']).toBe('private, no-store');
    expect(h['Content-Security-Policy']).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(h['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(h['Content-Security-Policy']).toContain("img-src 'self' blob: data: https://projref.supabase.co");
    expect(h['Content-Security-Policy']).toContain("frame-ancestors 'none'");
  });

  it('permits only /login, /auth/accept-invite, and /robots.txt without auth', () => {
    expect(isPublicRoute('/login')).toBe(true);
    expect(isPublicRoute('/auth/accept-invite')).toBe(true);
    expect(isPublicRoute('/robots.txt')).toBe(true);
    expect(isPublicRoute('/weekly')).toBe(false);
    expect(isPublicRoute('/api/admin/users/invite')).toBe(false);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/unit/security-headers.test.ts`
Expected: FAIL — cannot resolve `@/app/robots` and `@/lib/security/headers`.

- [ ] **Step 4: Implement `robots.ts`, `headers.ts`, `middleware.ts`, Supabase clients & `src/types/database.ts`**

Implement exact headers from `db-rls-security-blueprint.md` §7 (`'unsafe-eval'` ONLY when `isDev === true`; `noStore: true` on `/api/*`, `/auth/*`, `/login`, `/weekly/*/print`), per-request nonce + `@supabase/ssr` cookie refresh + `/login` redirect + `/settings` `admin` guard in `src/middleware.ts`, Supabase clients, and all 15 table + `SnapshotPayloadV1` (`schema_version: 1`) types in `src/types/database.ts`.

- [ ] **Step 5: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/unit/security-headers.test.ts` and `npm run typecheck`
Expected: PASS (3/3 tests, 0 TypeScript errors).

- [ ] **Step 6: Commit**

Run: `git add package.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts playwright.config.ts .env.example src/app/robots.ts src/lib/security/headers.ts src/middleware.ts src/lib/supabase src/types/database.ts tests/unit/security-headers.test.ts` then `git commit -m "chore: scaffold Next.js workspace, security headers, and Supabase SSR clients"`

---

### Task 2: PostgreSQL 15-Table Schema, Integrity Triggers, RLS & Private Storage

**Owner:** `@spec-architect` (Wave 0)
**Files:**
- Create: `supabase/migrations/0001_schema_and_triggers.sql`
- Create: `supabase/migrations/0002_rls_and_storage.sql`
- Test: `supabase/tests/rls_and_triggers.test.sql`

**Interfaces:**
- Consumes: PostgreSQL 15+ / Supabase Auth (`auth.users`, `auth.uid()`, `storage.buckets`, `storage.objects`).
- Produces:
  - All 15 `public` tables (`profiles`, `workspace_settings`, `workstreams`, `weekly_snapshots`, `snapshot_internal_notes`, `milestones`, `tasks`, `issues`, `deliverables`, `routine_templates`, `routine_runs`, `cycle_definitions`, `cycle_entities`, `comments`, `action_items`) with CHECK constraints, indexes, and 9 integrity/immutability triggers (`db-rls-security-blueprint.md` §2).
  - Security helper RPCs: `public.current_user_role()`, `public.get_team_roster()`, `public.can_viewer_access_target(p_target_type, p_target_id)`, `public.is_deliverable_object_captured(p_object_path)`.
  - Private Storage bucket `deliverables` (`public = false`, 5 MB limit, `image/webp` & `image/png` ONLY) + split `storage.objects` RLS policies.

- [ ] **Step 1: Write failing SQL verification suite (`T-01`..`T-10`, `T-13`, `T-15`, RF-4)**

```sql
-- supabase/tests/rls_and_triggers.test.sql (key assertions pinned verbatim)
-- T-15: Assert 0 columns in information_schema.columns matching '(amount|baht|thb|price|cost|rebate_val|revenue|currency|money)'
-- T-01: SET LOCAL ROLE anon -> SELECT on all 15 tables returns 0 rows / 42501
-- T-02..T-04: viewer JWT -> 0 team_internal rows, 0 draft snapshots, 0 snapshot_internal_notes rows, profiles returns own row only, get_team_roster() exposes no email column
-- T-05 / T-06 / RF-4: editor INSERT comments(visibility='team_internal', is_followup_flag=true) FAILS comments_followup_visibility_chk; editor INSERT action_items(source_comment_id=<internal comment>) FAILS trg_action_items_lifecycle(); viewer UPDATE comments SET is_resolved=true FAILS
-- T-08 / T-09: editor archiving workstream FAILS; editor deleting captured storage object FAILS while admin succeeds; setting profiles.is_active=false makes current_user_role() NULL immediately
-- T-10: viewer direct SELECT on storage.objects in bucket 'deliverables' returns 0 rows
-- T-13: published snapshot rejects UPDATE status='draft', leadership_payload mutation, internal_payload mutation, DELETE snapshot_internal_notes, DELETE weekly_snapshots, direct INSERT status='published', and invalid featured_deliverable_ids; permits headline + valid featured_deliverable_ids + snapshot_internal_notes.notes
-- Locked Decision #2: UPDATE workspace_settings SET viewer_default_landing='live' FAILS CHECK (= 'latest_published')
```

- [ ] **Step 2: Run DB test to verify failure**

Run: `npx supabase test db`
Expected: FAIL — tables/policies/functions do not exist yet.

- [ ] **Step 3: Implement `0001_schema_and_triggers.sql` and `0002_rls_and_storage.sql`**

Transcribe the exact 15-table DDL, all 9 triggers (`recompute_milestone_progress` resetting to `0` on `v_total = 0`, `trg_snapshot_internal_notes_immutability` on `BEFORE UPDATE OR DELETE`, `trg_weekly_snapshots_immutability` on `BEFORE INSERT OR UPDATE OR DELETE` permitting `auth.uid() IS NULL` seed, `comments_followup_visibility_chk`, `workspace_settings.viewer_default_landing CHECK (= 'latest_published')`), 15-table RLS policies, helper functions, and private `deliverables` Storage RLS from `db-rls-security-blueprint.md` §2 & §4 verbatim.

- [ ] **Step 4: Reset local DB and run SQL tests to verify pass**

Run: `npx supabase db reset --no-seed` then `npx supabase test db`
Expected: PASS — all `T-01`..`T-10`, `T-13`, `T-15`, RF-4 assertions green.

- [ ] **Step 5: Commit**

Run: `git add supabase/migrations/0001_schema_and_triggers.sql supabase/migrations/0002_rls_and_storage.sql supabase/tests/rls_and_triggers.test.sql` then `git commit -m "feat(db): add 15-table PostgreSQL schema, triggers, RLS, and private storage policies"`

---

### Task 3: Atomic SQL RPCs (`prepare_weekly_draft`, `publish_weekly_snapshot`, `clone_cycle`, `ensure_weekly_routine_run`)

**Owner:** `@spec-architect` (Wave 0)
**Files:**
- Create: `supabase/migrations/0003_rpcs.sql`
- Test: `supabase/tests/rpcs.test.sql`

**Interfaces:**
- Consumes: All 15 tables, `current_user_role()`, and immutability triggers from Task 2.
- Produces:
  - `public.prepare_weekly_draft(p_week_key text DEFAULT NULL) RETURNS jsonb`
  - `public.publish_weekly_snapshot(p_snapshot_id uuid) RETURNS jsonb`
  - `public.clone_cycle(p_source_cycle_id uuid, p_new_name text, p_deactivate_source boolean DEFAULT true) RETURNS jsonb`
  - `public.ensure_weekly_routine_run(p_template_id uuid, p_week_key text DEFAULT NULL) RETURNS uuid` (`SECURITY INVOKER` + `current_user_role() IN ('admin', 'editor')`)

- [ ] **Step 1: Write failing RPC tests covering `T-07`, `T-11`, `T-12`, `T-14` & RF-3**

```sql
-- supabase/tests/rpcs.test.sql (key assertions pinned verbatim)
-- T-07: viewer calling prepare_weekly_draft / publish_weekly_snapshot / clone_cycle / ensure_weekly_routine_run raises 42501
-- T-11 / RF-3 (Mid-Week Delta & Late Previous-Week Cutoff):
--   1. Publish W51 Fri 16:00 BKK -> complete Task X Fri 19:00 BKK -> prepare & publish W52 -> Task X absent from W51, captured in W52 (captured_in_snapshot_id = W52.id), W51 tasks not duplicated.
--   2. Late Mon W52 preparing W51 -> task created Mon 09:00 W52 is NOT captured into W51 and NOT carried over by W51; deliverable tagged week_key = W52 is NOT swallowed by W51.
-- T-12 / RF-3 (Carry-Over Scope & Idempotency):
--   Before publish: backlog(active)=0, todo(active)=0, in_progress(maintenance)=0, blocked(archived)=0, done(active)=0, open_issue(active)=0, resolved_issue(active)=0.
--   After publish: frozen leadership_payload records carry_over_count=0 (pre-increment); live rows increment +1 ONLY on todo(active), in_progress(maintenance), open_issue(active); backlog/done/resolved/archived stay 0; re-calling publish_weekly_snapshot raises 22023 and never increments.
-- Untouched active routine_template on workstream with weekly_routine=true emits virtual status='pending' + history_12w with NULL for prior no-run weeks.
-- T-14: clone_cycle(q4_id, 'Q1 2027') preserves display_name, alias_code, owner_id, visibility, sort_order; resets current_stage_id=stage_1, reconciliation_status='not_checked', variance_note=NULL, external_link=NULL, last_checked_at=NULL, checked_by=NULL, due_date=NULL; deactivates source cycle.
```

- [ ] **Step 2: Run RPC tests to verify failure**

Run: `npx supabase test db`
Expected: FAIL — RPC functions do not exist.

- [ ] **Step 3: Implement `supabase/migrations/0003_rpcs.sql`**

Implement `_build_visibility_payload`, `_build_snapshot_payloads`, `prepare_weekly_draft`, `publish_weekly_snapshot`, `clone_cycle`, and `ensure_weekly_routine_run` matching `db-rls-security-blueprint.md` §5 verbatim (advisory xact locks, GUC `cadence.allow_snapshot_publish`, Bangkok `cutoff_at`, `schema_version: 1`, untouched active `routine_templates` virtual `'pending'` + nullable `history_12w`, `d.week_key <= p_week_key` deliverable guard, `REVOKE ALL FROM PUBLIC`).

- [ ] **Step 4: Reset DB and run SQL tests to verify pass**

Run: `npx supabase db reset --no-seed` then `npx supabase test db`
Expected: PASS — all `T-07`, `T-11`, `T-12`, `T-14`, RF-3 assertions green.

- [ ] **Step 5: Commit**

Run: `git add supabase/migrations/0003_rpcs.sql supabase/tests/rpcs.test.sql` then `git commit -m "feat(db): add atomic weekly snapshot, cycle clone, and routine ensure RPCs"`

---

## Wave 1A — Parallel Pure Core Foundations (Zero Intra-Wave Dependencies)

### Task 4: Idempotent Starter Seed SQL & Admin Bootstrap Script

**Owner:** `@domain-planner` (Wave 1A)
**Files:**
- Create: `supabase/seed.sql`
- Create: `scripts/bootstrap-admin.ts`
- Test: `tests/unit/seed-integrity.test.ts`

**Interfaces:**
- Consumes: Schema from Task 2, `createAdminSupabaseClient()` from Task 1.
- Produces:
  - Idempotent `supabase/seed.sql` dynamically anchored to current Bangkok ISO week (`curr_week`, `prev_week`, `prev_week_2`, `prev_week_3`)
  - `bootstrapInitialAdmin(opts: { email: string; password: string; fullName: string }): Promise<{ userId: string; created: boolean }>` in `scripts/bootstrap-admin.ts`

- [ ] **Step 1: Write failing seed integrity & non-confidentiality tests**

```ts
// tests/unit/seed-integrity.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('Starter Seed Data Integrity & Privacy Invariants', () => {
  const sql = readFileSync('supabase/seed.sql', 'utf8');

  it('seeds all 4 real workstreams, 10 anonymized DIST aliases, and 5-step Procurement routine', () => {
    for (const slug of [
      'procurement-dashboard',
      'partnership-dashboard',
      'it-asset-data-dashboard',
      'sub-contract-dashboard',
    ]) {
      expect(sql).toContain(slug);
    }
    for (let i = 1; i <= 10; i++) {
      expect(sql).toContain(`DIST-${String(i).padStart(2, '0')}`);
    }
    for (let i = 1; i <= 5; i++) {
      expect(sql).toContain(`proc_step_${i}`);
    }
  });

  it('contains zero baht/monetary figures, locks latest_published, and seeds last_carried_week_key', () => {
    expect(sql).not.toMatch(/฿|\b\d{1,3}(,\d{3})+\s*(บาท|THB|baht)/i);
    expect(sql).toContain('last_carried_week_key');
    expect(sql).toContain("'latest_published'");
    expect(sql).toContain('ON CONFLICT');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/seed-integrity.test.ts`
Expected: FAIL — `ENOENT` reading `supabase/seed.sql`.

- [ ] **Step 3: Implement `supabase/seed.sql` and `scripts/bootstrap-admin.ts`**

- Implement `supabase/seed.sql` per `workflows-and-seed-spec.md` §2: singleton `workspace_settings` (`workspace_name = 'Cadence'`, `weekly_meeting_day = 5`, `default_mask_aliases = true`, `viewer_default_landing = 'latest_published'`), 4 workstreams, 11 milestones, 18 tasks (`done`, `in_progress`, `todo`, `blocked`, `backlog`, `team_internal`; every `carry_over_count >= 1` seeds `last_carried_week_key = prev_week`), 4 issues (0 on IT Asset; carried rows seed `last_carried_week_key = prev_week`), Procurement 5-step template + 4 runs (`prev_week_3`..`curr_week`), Partnership `Q4 2026` 7-stage cycle + `DIST-01`..`DIST-10`, 1 published `prev_week` snapshot + `snapshot_internal_notes` + 2 open `action_items`, and 0 deliverables. Guard all inserts with `ON CONFLICT DO NOTHING`.
- Implement `scripts/bootstrap-admin.ts` validating `password.length >= 12`, creating initial `auth.users` row via `createUser({ email_confirm: true })`, and upserting `public.profiles` (`role = 'admin'`, `viewer_tier = null`, `default_view = 'operational'`, `is_active = true`).

- [ ] **Step 4: Verify seed idempotency on Postgres and run unit tests**

Run: `npx vitest run tests/unit/seed-integrity.test.ts` and `npx supabase db reset` (plus re-executing `supabase/seed.sql` a second time to verify zero duplicates)
Expected: PASS (2/2 tests, identical row counts on double-seed).

- [ ] **Step 5: Commit**

Run: `git add supabase/seed.sql scripts/bootstrap-admin.ts tests/unit/seed-integrity.test.ts` then `git commit -m "feat(seed): add idempotent non-confidential starter seed SQL and admin bootstrap script"`

---

### Task 5: Pure Domain Logic, Thai+English Glossary & Zod Validation Schemas

**Owner:** `@domain-planner` (Wave 1A)
**Files:**
- Create: `src/lib/domain/iso-week.ts`, `src/lib/domain/carry-over.ts`, `src/lib/domain/weekly-diff.ts`, `src/lib/domain/snapshot-projection.ts`, `src/lib/domain/alias-mask.ts`, `src/lib/domain/cycle-summary.ts`, `src/lib/domain/glossary.ts`
- Create: `src/lib/validation/schemas.ts`
- Test: `tests/unit/domain-logic.test.ts`

**Interfaces:**
- Consumes: Types from `src/types/database.ts` (Task 1).
- Produces:
  - `getBangkokIsoWeek(date?: Date): { weekKey: string; weekStart: string; weekEnd: string }`, `getSelectableDraftWeeks(now: Date, publishedWeekKeys: string[]): string[]`, `computeBangkokCutoff(weekKey: string, now: Date): Date`, `formatThaiWeekRange(weekStart: string, weekEnd: string): string`, `computeIssueAgeDays(openedAt: string, refDate?: Date): number` in `iso-week.ts`
  - `isCarryOverEligible(item: { status: string; workstreamStatus: string; lastCarriedWeekKey: string | null }, weekKey: string): boolean` in `carry-over.ts`
  - `buildLiveWeeklyDiff(input: LiveDiffInput): WeeklyDiffResult` (excludes `backlog` & `archived`; escalates `completed_with_issues` routine runs) in `weekly-diff.ts`
  - `resolveFeaturedDeliverables(snapshot: WeeklySnapshotRow): SnapshotDeliverable[]` (`weekly_snapshots.featured_deliverable_ids` source of truth) & `projectMeetingSafeView<T>(data: T, opts: { meetingMode: boolean; isPrint?: boolean }): T` in `snapshot-projection.ts`
  - `formatCycleEntityLabel(entity: { display_name: string; alias_code: string }, maskAliases: boolean): { primary: string; secondary: string | null }` in `alias-mask.ts`
  - `computeCycleSummary(stages: CycleStage[], entities: Pick<CycleEntityRow, 'current_stage_id' | 'reconciliation_status'>[]): CycleSummary` in `cycle-summary.ts`
  - `STATUS_LABELS`, `NAV_LABELS`, `MICROCOPY`, `formatCarryOverPill(n)`, `formatBlockerAge(days)` in `glossary.ts` (zero emojis)
  - Zod schemas `createTaskSchema`, `createIssueSchema`, `createCommentSchema`, `updateRoutineRunSchema`, `updateCycleEntitySchema`, `inviteUserSchema`, `passwordSchema` (`min(12)`), `editPublishedNotesSchema` in `schemas.ts`

- [ ] **Step 1: Write failing domain logic, RF-3 & validation tests**

```ts
// tests/unit/domain-logic.test.ts
import { describe, it, expect } from 'vitest';
import { getBangkokIsoWeek, computeBangkokCutoff, getSelectableDraftWeeks, computeIssueAgeDays } from '@/lib/domain/iso-week';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { resolveFeaturedDeliverables } from '@/lib/domain/snapshot-projection';
import { createCommentSchema, passwordSchema } from '@/lib/validation/schemas';
import { STATUS_LABELS, MICROCOPY } from '@/lib/domain/glossary';

describe('Domain Logic, ISO Week (RF-3), Alias Mask & Validation', () => {
  it('handles 53-week ISO boundary in Asia/Bangkok (2026-12-31 -> 2026-W53)', () => {
    const res = getBangkokIsoWeek(new Date('2026-12-31T10:00:00+07:00'));
    expect(res.weekKey).toBe('2026-W53');
    expect(res.weekStart).toBe('2026-12-28');
    expect(res.weekEnd).toBe('2027-01-03');
  });

  it('caps past-week cutoff at Sunday 23:59:59.999+07 and allows only current/prev unpublished week (RF-3)', () => {
    const monW52 = new Date('2026-12-21T10:00:00+07:00');
    expect(getSelectableDraftWeeks(monW52, ['2026-W50'])).toEqual(['2026-W52', '2026-W51']);
    expect(computeBangkokCutoff('2026-W51', monW52).toISOString()).toBe('2026-12-20T16:59:59.999Z');
    expect(computeIssueAgeDays('2026-12-21T02:00:00+07:00', monW52)).toBe(0);
  });

  it('never leaks display_name when maskAliases is true', () => {
    expect(formatCycleEntityLabel({ display_name: 'Secret Partner Co.', alias_code: 'DIST-01' }, true))
      .toEqual({ primary: 'DIST-01', secondary: null });
  });

  it('uses weekly_snapshots.featured_deliverable_ids over frozen is_featured flags', () => {
    const snap = {
      featured_deliverable_ids: ['d2'],
      leadership_payload: { deliverables: [{ id: 'd1', is_featured: true }, { id: 'd2', is_featured: false }] },
    } as any;
    expect(resolveFeaturedDeliverables(snap).map((d) => d.id)).toEqual(['d2']);
  });

  it('rejects team_internal follow-up flag, passwords < 12 chars, and any emoji in glossary', () => {
    expect(createCommentSchema.safeParse({
      target_type: 'task', target_id: '00000000-0000-0000-0000-000000000001',
      body: 'secret internal note', visibility: 'team_internal', is_followup_flag: true,
    }).success).toBe(false);
    expect(passwordSchema.safeParse('short11char').success).toBe(false);
    expect(JSON.stringify({ STATUS_LABELS, MICROCOPY })).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/domain-logic.test.ts`
Expected: FAIL — modules under `@/lib/domain/*` and `@/lib/validation/schemas` not found.

- [ ] **Step 3: Implement all pure domain helpers, glossary & Zod schemas**

Implement exact pinned Thai+English strings from `workflows-and-seed-spec.md` §3 (`ปกติ · On Track`, `เฝ้าระวัง · At Risk`, `ติดขัด · Blocked`, `Backlog`, `เปิดวันนี้`, `ค้าง {n} วัน`, `ค้าง {n}W`, `เรียบร้อย`, `เสร็จ (มีประเด็น)`), `Asia/Bangkok` ISO math via `@date-fns/tz`, and strict Zod refinements (`is_followup_flag` forbidden on `team_internal`; `variance_note` required on `mismatch`; `notes >= 5` chars on `completed_with_issues`/`skipped`; `https?://` external links).

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/domain-logic.test.ts`
Expected: PASS (5/5 tests green).

- [ ] **Step 5: Commit**

Run: `git add src/lib/domain src/lib/validation tests/unit/domain-logic.test.ts` then `git commit -m "feat(domain): add Bangkok ISO week, weekly diff, alias mask, glossary, and Zod schemas"`

---

---

## Wave 1B — Parallel Shell & Backend Core (After Wave 1A Passes, Zero Overlap)

### Task 6: Editorial Design System, Fonts, UI Primitives, App Shell & Meeting Mode Context

**Owner:** `@ui-designer` (Wave 1B)
**Files:**
- Create: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`
- Create: `src/components/ui/status-pill.tsx`, `src/components/ui/carry-over-badge.tsx`, `src/components/ui/blocker-age-pill.tsx`, `src/components/ui/editorial-card.tsx`, `src/components/ui/empty-state.tsx`, `src/components/ui/supabase-pause-notice.tsx`
- Create: `src/components/layout/app-shell.tsx`, `src/components/layout/meeting-mode-context.tsx`
- Test: `tests/unit/ui-primitives.test.tsx`

**Interfaces:**
- Consumes: `STATUS_LABELS`, `NAV_LABELS`, `MICROCOPY`, `formatCarryOverPill`, `formatBlockerAge` (Task 5); `ProfileRow`, `WorkstreamRow`, `WorkspaceSettingsRow` (Task 1).
- Produces:
  - `MeetingModeProvider` (props: `{ defaultView: ViewMode; defaultMaskAliases: boolean; initialMeetingMode?: boolean; children: React.ReactNode }`) & `useMeetingMode(): { meetingMode: boolean; setMeetingMode: (v: boolean) => void; maskAliases: boolean; toggleMaskAliases: () => void; viewMode: ViewMode; setViewMode: (v: ViewMode) => void }` in `meeting-mode-context.tsx`
  - `<AppShell profile workstreams workspaceName openBlockerCount children />` in `app-shell.tsx`
  - `<StatusPill domain value />`, `<CarryOverBadge count />`, `<BlockerAgePill ageDays waitingOn />`, `<EditorialCard />`, `<EmptyState />`, `<SupabasePauseNotice />` in `src/components/ui/*`

- [ ] **Step 1: Write failing UI primitive, Thai diacritic clearance (RF-2), Meeting Mode state & Supabase pause (RF-5) tests**

```tsx
// tests/unit/ui-primitives.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatusPill } from '@/components/ui/status-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { SupabasePauseNotice } from '@/components/ui/supabase-pause-notice';
import { MeetingModeProvider, useMeetingMode } from '@/components/layout/meeting-mode-context';

describe('Editorial UI Primitives (RF-2, RF-5)', () => {
  it('renders Thai status pills with diacritic-safe line-height >= 1.45 and zero emojis (RF-2)', () => {
    const { container } = render(<StatusPill domain="health" value="at_risk" />);
    const pill = screen.getByText('เฝ้าระวัง · At Risk').closest('span');
    expect(pill?.className).toContain('leading-[1.45]');
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('escalates CarryOverBadge (1W neutral, 2W warn, 3W+ crit) and omits 0', () => {
    const { rerender, container } = render(<CarryOverBadge count={0} />);
    expect(container.firstChild).toBeNull();
    rerender(<CarryOverBadge count={3} />);
    expect(screen.getByText('ค้าง 3W').className).toContain('text-crit-ink');
  });

  it('formats BlockerAgePill 0 days as เปิดวันนี้ with waitingOn chip', () => {
    render(<BlockerAgePill ageDays={0} waitingOn="IT" />);
    expect(screen.getByText('เปิดวันนี้')).toBeTruthy();
    expect(screen.getByText('รอ: IT')).toBeTruthy();
  });

  it('never auto-unmasks aliases when entering Meeting Mode and renders Supabase pause notice (RF-5)', () => {
    function Probe() {
      const m = useMeetingMode();
      return (
        <div>
          <span data-testid="mask">{String(m.maskAliases)}</span>
          <button onClick={() => m.setMeetingMode(true)}>enter</button>
        </div>
      );
    }
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <Probe />
      </MeetingModeProvider>
    );
    fireEvent.click(screen.getByText('enter'));
    expect(screen.getByTestId('mask').textContent).toBe('true');
    render(<SupabasePauseNotice />);
    expect(screen.getByText(/Resume/i)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/ui-primitives.test.tsx`
Expected: FAIL — UI component modules not found.

- [ ] **Step 3: Implement `globals.css`, fonts, primitives, `AppShell` & `MeetingModeProvider`**

- Populate `src/app/globals.css` with exact tokens from `editorial-design-system.md` §2.1 (`#F8F7F4`, `#FFFFFF`, `#F2F0EB`, `#E6E3DC`, `#171717`, `#57534E`, `#6B655E`, `#1E3A5F`, `.meeting-mode` projector overrides).
- Load `IBM_Plex_Sans`, `IBM_Plex_Sans_Thai`, and `IBM_Plex_Mono` via `next/font/google` in `src/app/layout.tsx`.
- Implement `src/app/(app)/layout.tsx` fetching current profile + active/maintenance workstreams + `workspace_settings`, catching Supabase 7-day pause connection timeout to render `<SupabasePauseNotice />` (**RF-5**).
- Implement `AppShell` (`236px` `#F2F0EB` rail unmounted when `meetingMode === true`, `Settings` nav strictly `admin`-only, user profile footer linking to `/account` for self-service TOTP 2FA). All truncated Thai labels include `leading-[1.45] py-[2px]` (**RF-2**).

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/ui-primitives.test.tsx`
Expected: PASS (4/4 tests green).

- [ ] **Step 5: Commit**

Run: `git add src/app/globals.css src/app/layout.tsx src/app/(app)/layout.tsx src/components/ui src/components/layout tests/unit/ui-primitives.test.tsx` then `git commit -m "feat(ui): add editorial design tokens, Thai fonts, primitives, and AppShell with Meeting Mode context"`

---

### Task 7: Option A Invite-Only Auth, Anti-Prefetch `/auth/accept-invite`, Admin/Storage APIs & Server Actions

**Owner:** `@spec-architect` (Wave 1B)
**Files:**
- Create: `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/auth/accept-invite/page.tsx`, `src/components/auth/accept-invite-card.tsx`
- Create: `src/lib/supabase/signed-urls.ts`
- Create: `src/app/api/admin/users/invite/route.ts`, `src/app/api/admin/users/[id]/reset-link/route.ts`, `src/app/api/admin/users/[id]/route.ts`, `src/app/api/admin/export-backup/route.ts`
- Create: `src/app/api/deliverables/signed-urls/route.ts`
- Create: `src/lib/actions/snapshots.ts`, `src/lib/actions/workstreams.ts`, `src/lib/actions/routines.ts`, `src/lib/actions/cycles.ts`, `src/lib/actions/comments-actions.ts`, `src/lib/actions/settings.ts`
- Test: `tests/integration/auth-and-apis.test.tsx`

**Interfaces:**
- Consumes: Supabase clients (Task 1), Zod schemas (Task 5), RPCs (Task 3).
- Produces:
  - `<AcceptInviteCard tokenHash type verifyOtpFn? />` in `src/components/auth/accept-invite-card.tsx` (rendered by async Next.js 15 `src/app/auth/accept-invite/page.tsx` awaiting `searchParams: Promise<{ token_hash?: string; type?: string }>`)
  - `signAuthorizedDeliverablePaths(opts: { source: 'deliverable' | 'snapshot'; id: string; paths: string[]; meetingMode?: boolean }): Promise<Array<{ path: string; signedUrl: string | null; expiresAt: string | null }>>` in `src/lib/supabase/signed-urls.ts` (shared by `POST /api/deliverables/signed-urls` and Server Components in Tasks 8, 12, 15)
  - `POST /api/admin/users/invite` -> `{ userId: string; activationUrl: string }` (anti-prefetch `/auth/accept-invite?token_hash=...&type=invite`, zero email sent)
  - `POST /api/admin/users/[id]/reset-link` -> `{ activationUrl: string }`
  - `PATCH /api/admin/users/[id]` -> updates `role`/`viewer_tier`/`default_view`/`is_active` (calls `updateUserById(uid, { ban_duration: '876000h' })` on deactivate)
  - `GET /api/admin/export-backup` -> JSON metadata export of all 15 tables (no binaries)
  - `POST /api/deliverables/signed-urls` -> `{ items: Array<{ path: string; signedUrl: string | null; expiresAt: string | null }> }` (`Cache-Control: private, no-store`, 900s TTL, RLS-authorized)
  - Typed Server Actions: `prepareWeeklyDraftAction`, `publishWeeklySnapshotAction`, `updatePublishedNotesAction`, `createWorkstreamAction`, `updateWorkstreamAction`, `archiveWorkstreamAction`, `upsertMilestoneAction`, `upsertTaskAction`, `upsertIssueAction`, `ensureRoutineRunAction`, `updateRoutineRunAction`, `updateRoutineTemplateAction`, `updateCycleEntityAction`, `cloneCycleAction`, `createCommentWithOptionalFollowupAction`, `resolveActionItemAction`, `createDeliverableAction`, `deleteDeliverableAction`, `updateWorkspaceSettingsAction`, `updateOwnProfileAction`.

- [ ] **Step 1: Write failing auth anti-prefetch (RF-1 / T-17), Admin API (`T-08`) & Signed URL (`T-10`) tests**

```tsx
// tests/integration/auth-and-apis.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AcceptInviteCard } from '@/components/auth/accept-invite-card';
import { POST as invitePOST } from '@/app/api/admin/users/invite/route';
import { POST as signedUrlPOST } from '@/app/api/deliverables/signed-urls/route';

describe('Option A Auth Anti-Prefetch (RF-1 / T-17) & API Authorization (T-08 / T-10)', () => {
  it('performs ZERO verifyOtp calls on GET /auth/accept-invite render (RF-1)', () => {
    const verifySpy = vi.fn();
    render(<AcceptInviteCard tokenHash="tok_123" type="invite" verifyOtpFn={verifySpy} />);
    expect(screen.getByRole('button', { name: /ยืนยันการเข้าร่วมและตั้งรหัสผ่าน/ })).toBeTruthy();
    expect(verifySpy).not.toHaveBeenCalled();
  });

  it('rejects non-admin callers on POST /api/admin/users/invite with 401/403 (T-08)', async () => {
    const req = new Request('http://localhost/api/admin/users/invite', {
      method: 'POST',
      body: JSON.stringify({ email: 'ba@example.local', full_name: 'BA', role: 'editor', viewer_tier: null }),
    });
    const res = await invitePOST(req);
    expect([401, 403]).toContain(res.status);
  });

  it('returns 401/403/404 and Cache-Control: private, no-store on unauthorized signed-url path (T-10)', async () => {
    const req = new Request('http://localhost/api/deliverables/signed-urls', {
      method: 'POST',
      body: JSON.stringify({ source: 'deliverable', id: '00000000-0000-0000-0000-000000000099', paths: ['ws/file.webp'] }),
    });
    const res = await signedUrlPOST(req);
    expect([401, 403, 404]).toContain(res.status);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/integration/auth-and-apis.test.tsx`
Expected: FAIL — `AcceptInviteCard` and route handlers do not exist.

- [ ] **Step 3: Implement Option A Auth pages, `AcceptInviteCard`, `signAuthorizedDeliverablePaths`, Admin/Signed-URL API routes & Server Actions**

- `/login`: Email + Password (`signInWithPassword`) + TOTP `aal1 -> aal2` step. Zero sign-up link, zero Magic Link / Email OTP.
- `/auth/accept-invite/page.tsx` (async Server Component awaiting `searchParams: Promise<...>`) renders `<AcceptInviteCard />`: static `GET` confirmation button performing zero verification on `GET` (**RF-1**); explicit click invokes `verifyOtp({ token_hash, type })`, strips query params via `window.history.replaceState({}, '', '/auth/accept-invite')`, sets `>= 12`-char password via `updateUser({ password })`, redirects to `/weekly`.
- `/api/admin/*`: Verify active `admin` via user-scoped SSR client before `createAdminSupabaseClient()`. Never return raw Supabase `action_link` — return `${NEXT_PUBLIC_APP_URL}/auth/accept-invite?token_hash=${hashed_token}&type=${type}`.
- `src/lib/supabase/signed-urls.ts` & `/api/deliverables/signed-urls`: Validate access via caller's RLS-scoped SSR client (`deliverables` or `weekly_snapshots`, checking `snapshot_internal_notes` ONLY for `admin`/`editor` when `meetingMode === false`), mint 900s Signed URL with `Cache-Control: private, no-store`, return `signedUrl: null` if missing.
- `src/lib/actions/*`: Typed Server Actions validating with Task 5 Zod schemas and calling Task 3 RPCs (including `upsertMilestoneAction`, `updateWorkspaceSettingsAction`, `updateOwnProfileAction`).

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/integration/auth-and-apis.test.tsx` and `npm run typecheck`
Expected: PASS (3/3 tests, 0 TypeScript errors).

- [ ] **Step 5: Commit**

Run: `git add src/app/page.tsx src/app/login src/app/auth src/components/auth src/lib/supabase/signed-urls.ts src/app/api src/lib/actions tests/integration/auth-and-apis.test.tsx` then `git commit -m "feat(auth,api): implement Option A zero-SMTP auth, admin invite/export APIs, signed URLs, and Server Actions"`

---

## Wave 2 — Parallel Leaf Feature Modules (4 Tasks, Zero Overlap, Zero Sibling Dependencies)

### Task 8: Deliverables Gallery (`/deliverables`), Client-Side Quick Redact Canvas & Auto-Refreshing Signed Images

**Owner:** `@ui-designer` (Wave 2)
**Files:**
- Create: `src/app/(app)/deliverables/page.tsx`
- Create: `src/components/deliverables/deliverables-gallery.tsx`, `src/components/deliverables/signed-deliverable-image.tsx`, `src/components/deliverables/quick-redact-modal.tsx`, `src/components/deliverables/redact-canvas-engine.ts`, `src/components/deliverables/before-after-slider.tsx`
- Test: `tests/unit/redact-and-signed-image.test.tsx`

**Interfaces:**
- Consumes: `signAuthorizedDeliverablePaths`, `POST /api/deliverables/signed-urls`, `createDeliverableAction`, `deleteDeliverableAction` (Task 7); `get_team_roster()` (Task 2 — resolves live `created_by` display names for `viewer`); `createBrowserSupabaseClient()` (Task 1); `useMeetingMode` (Task 6).
- Produces:
  - `computeScaledDimensions(w: number, h: number, maxWidth: number): { width: number; height: number }` & `renderRedactedWebP(image: HTMLImageElement | ImageBitmap, rects: RedactRect[], opts?: { maxWidth?: number; quality?: number; pixelBlock?: number }): Promise<{ blob: Blob; width: number; height: number }>` in `redact-canvas-engine.ts`
  - `<SignedDeliverableImage source sourceId path initialSignedUrl alt className />` (auto-refreshes once on `403`/`400` per **RF-5**, falls back cleanly to `"ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว"` if purged)
  - `<QuickRedactModal workstreams defaultWorkstreamId defaultWeekKey onUploaded />`
  - `<BeforeAfterSlider beforeUrl afterUrl title caption externalUrl />` (`role="slider"`, `←`/`→`/`Home`/`End`/`Esc`)
  - `<DeliverablesGallery deliverables signedUrls workstreams canEdit defaultWorkstreamId />`

- [ ] **Step 1: Write failing tests for client-side redaction pipeline, Before/After slider & Signed URL auto-refresh (RF-5)**

```tsx
// tests/unit/redact-and-signed-image.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SignedDeliverableImage } from '@/components/deliverables/signed-deliverable-image';
import { BeforeAfterSlider } from '@/components/deliverables/before-after-slider';
import { computeScaledDimensions } from '@/components/deliverables/redact-canvas-engine';

describe('Client-Side Redaction, Before/After Slider & Signed-URL Auto-Refresh (RF-5)', () => {
  it('scales images proportionally to maxWidth=1920px without upscaling smaller images', () => {
    expect(computeScaledDimensions(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(computeScaledDimensions(1280, 720, 1920)).toEqual({ width: 1280, height: 720 });
  });

  it('silently refreshes expired 15-min Signed URL once on image error (RF-5)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [{ path: 'ws/img.webp', signedUrl: 'https://proj.supabase.co/fresh-url', expiresAt: '2099-01-01T00:00:00Z' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<SignedDeliverableImage source="deliverable" sourceId="d1" path="ws/img.webp" initialSignedUrl="https://proj.supabase.co/expired" alt="PO View" />);
    const img = screen.getByAltText('PO View') as HTMLImageElement;
    fireEvent.error(img);
    await waitFor(() => expect(img.src).toContain('fresh-url'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard ArrowRight on BeforeAfterSlider', () => {
    render(<BeforeAfterSlider beforeUrl="/b.webp" afterUrl="/a.webp" title="Redesign" caption="Clean" />);
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(Number(slider.getAttribute('aria-valuenow'))).toBe(55);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/redact-and-signed-image.test.tsx`
Expected: FAIL — deliverable components not found.

- [ ] **Step 3: Implement `redact-canvas-engine.ts`, `QuickRedactModal`, `SignedDeliverableImage`, `BeforeAfterSlider` & `/deliverables`**

- `redact-canvas-engine.ts`: Irreversible 18px downscale-upscale pixelation blur & matte solid mask (`#171717` / `#E6E3DC`) baked permanently into offscreen `<canvas>` pixels (`<= 1920px` wide, `image/webp` quality `0.82`, PNG fallback only; reject SVG at intake).
- `QuickRedactModal`: Drag/drop, file picker, and `Ctrl+V` clipboard paste (`Win+Shift+S`), single screenshot / dual-slot `before_after` (both slots redacted before upload) / `https://` link, Undo (`Ctrl+Z`), Reset, press-and-hold `[เทียบก่อนเบลอ]`, WebP compression size savings readout, uploading ONLY flattened redacted Blob to private bucket `deliverables` at `{workstream_id}/{uuid}.webp`.
- `SignedDeliverableImage`: Retries once via `POST /api/deliverables/signed-urls` on error (**RF-5**); renders `"ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว"` when missing/purged.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/redact-and-signed-image.test.tsx`
Expected: PASS (3/3 tests green).

- [ ] **Step 5: Commit**

Run: `git add src/app/(app)/deliverables src/components/deliverables tests/unit/redact-and-signed-image.test.tsx` then `git commit -m "feat(deliverables): add Quick Blur/Redact WebP canvas uploader, Before/After slider, and auto-refreshing signed images"`

---

### Task 9: Procurement Weekly Routine Log & Partnership 7-Stage Non-Financial Cycle Matrix

**Owner:** `@domain-planner` (Wave 2)
**Files:**
- Create: `src/components/routines/weekly-routine-tab.tsx`, `src/components/routines/routine-consistency-strip.tsx`, `src/components/routines/routine-template-drawer.tsx`
- Create: `src/components/cycles/cycle-matrix-tab.tsx`, `src/components/cycles/clone-cycle-modal.tsx`
- Test: `tests/unit/routines-and-cycles.test.tsx`

**Interfaces:**
- Consumes: `ensureRoutineRunAction`, `updateRoutineRunAction`, `updateRoutineTemplateAction`, `updateCycleEntityAction`, `cloneCycleAction` (Task 7); `computeCycleSummary`, `formatCycleEntityLabel` (Task 5); `useMeetingMode` (Task 6).
- Produces:
  - `<WeeklyRoutineTab workstreamId template runs12w currentWeekKey canEdit />`
  - `<RoutineConsistencyStrip history12w activeWeekKey onSelectWeek />` (`null` = no prior run vs `'pending'`)
  - `<CycleMatrixTab workstreamId cycles entities canEdit />` (zero financial/baht columns)

- [ ] **Step 1: Write failing tests for 12-week `null` vs `pending` strip, Partnership zero-financial matrix & Alias Mask**

```tsx
// tests/unit/routines-and-cycles.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { CycleMatrixTab } from '@/components/cycles/cycle-matrix-tab';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

describe('Procurement Routine Strip & Partnership Non-Financial Cycle Matrix', () => {
  it('distinguishes null (no run yet) from pending cells in 12-week strip', () => {
    const { container } = render(
      <RoutineConsistencyStrip
        history12w={[
          { week_key: '2026-W49', status: null },
          { week_key: '2026-W50', status: 'completed_with_issues' },
          { week_key: '2026-W51', status: 'pending' },
        ]}
        activeWeekKey="2026-W51"
      />
    );
    expect(container.querySelector('[data-week="2026-W49"]')?.getAttribute('data-state')).toBe('none');
    expect(container.querySelector('[data-week="2026-W51"]')?.getAttribute('data-state')).toBe('pending');
  });

  it('masks distributor display_name with zero tooltip leak and contains zero baht/currency columns', () => {
    const { container } = render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <CycleMatrixTab
          workstreamId="ws-part"
          cycles={[{
            id: 'c1', name: 'Q4 2026', is_active: true,
            stages: [
              { id: 'stage_1', order: 1, label: 'รอไฟล์ Excel', short_label: 'รอไฟล์', counts_as_ready_for_head: false, is_terminal: false },
              { id: 'stage_6', order: 6, label: 'ส่ง Head of Procurement', short_label: 'ส่ง Head', counts_as_ready_for_head: true, is_terminal: false },
            ],
          } as any]}
          entities={[{
            id: 'e1', cycle_id: 'c1', display_name: 'REAL_VENDOR_CORP', alias_code: 'DIST-03',
            current_stage_id: 'stage_1', reconciliation_status: 'mismatch', variance_note: 'PO ปลายเดือนยังไม่เข้า SAP',
          } as any]}
          canEdit={true}
        />
      </MeetingModeProvider>
    );
    expect(container.innerHTML).not.toContain('REAL_VENDOR_CORP');
    expect(screen.getByText('DIST-03')).toBeTruthy();
    expect(container.textContent).not.toMatch(/฿|บาท|Amount|Rebate %/i);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/routines-and-cycles.test.tsx`
Expected: FAIL — routine and cycle components not found.

- [ ] **Step 3: Implement Routine Log & Partnership Cycle Matrix components**

- `WeeklyRoutineTab`: Invokes `ensureRoutineRunAction` ONLY when `canEdit === true` (`viewer` renders read-only `pending` view). Renders 12-week strip (`null` `#F8F7F4` empty cell vs `pending` dashed hollow cell vs green `Check` / amber `AlertCircle` / stone `Minus`), self-contained `step_states` checklist, required anomaly note on `completed_with_issues`/`skipped`, `[สร้าง Issue ติดตามต่อ]` promotion button, and `RoutineTemplateDrawer` with sync-to-pending-run banner.
- `CycleMatrixTab` & `CloneCycleModal`: 7-dot inline stepper + dropdown (soft confirmation if promoting to `stage_5`/`stage_6`/`stage_7` while `not_checked`/`mismatch`), non-financial `not_checked | matched | mismatch` pill menu focusing `variance_note` on `mismatch` (placeholder `"ห้ามระบุจำนวนเงิน/บาท"`), hairline stage distribution bar, Alias Mask toggle (omitting `display_name` from DOM and tooltips when masked), and `[+ เริ่มรอบไตรมาสถัดไป]` modal invoking `cloneCycleAction`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/routines-and-cycles.test.tsx`
Expected: PASS (2/2 tests green).

- [ ] **Step 5: Commit**

Run: `git add src/components/routines src/components/cycles tests/unit/routines-and-cycles.test.tsx` then `git commit -m "feat(cadence): implement Procurement Weekly Routine Log and Partnership 7-stage non-financial Cycle Matrix"`

---

### Task 10: Blockers & Action Items Hub (`/blockers`) & Comments / Follow-up Flag Composer

**Owner:** `@domain-planner` (Wave 2)
**Files:**
- Create: `src/app/(app)/blockers/page.tsx`
- Create: `src/components/blockers/blockers-hub-view.tsx`
- Create: `src/components/comments/comments-thread.tsx`
- Test: `tests/unit/comments-followup.test.tsx`

**Interfaces:**
- Consumes: `createCommentWithOptionalFollowupAction`, `resolveActionItemAction` (Task 7); `get_team_roster()` (Task 2 — used for all colleague display names on viewer live views); `BlockerAgePill`, `CarryOverBadge`, `StatusPill` (Task 6); `useMeetingMode` (Task 6).
- Produces:
  - `<CommentsThread targetType targetId comments currentProfile roster workstreamId snapshotId />` (disables/unchecks `is_followup_flag` on `team_internal` per **RF-4**)
  - `<BlockersHubView actionItems issues workstreams roster canEdit />`

- [ ] **Step 1: Write failing tests for Follow-up Flag internal non-leakage guard (RF-4)**

```tsx
// tests/unit/comments-followup.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CommentsThread } from '@/components/comments/comments-thread';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

describe('Comments Thread & Follow-up Non-Leakage Guard (RF-4)', () => {
  it('unchecks and disables Follow-up Action Item flag when editor selects team_internal', () => {
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <CommentsThread
          targetType="workstream"
          targetId="ws-1"
          comments={[]}
          roster={[]}
          currentProfile={{ id: 'u1', role: 'editor', full_name: 'BA' } as any}
        />
      </MeetingModeProvider>
    );
    const flagBox = screen.getByLabelText(/แท็กเป็นรายการติดตาม/i) as HTMLInputElement;
    fireEvent.click(flagBox);
    expect(flagBox.checked).toBe(true);
    fireEvent.click(screen.getByLabelText(/ภายในทีม/i));
    expect(flagBox.checked).toBe(false);
    expect(flagBox.disabled).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/comments-followup.test.tsx`
Expected: FAIL — `CommentsThread` not found.

- [ ] **Step 3: Implement `/blockers`, `BlockersHubView` & `CommentsThread`**

- `CommentsThread`: Unmounts composer in Meeting Mode; forces `visibility = 'leadership_visible'` for `viewer`; for `admin`/`editor`, selecting `team_internal` clears and disables `is_followup_flag` (**RF-4**).
- `/blockers`: Queries `action_items`, `issues`, `workstreams`, and `get_team_roster()`, rendering stacked editorial tables for (1) Leadership Follow-up Action Items (1-click `[ปิดรายการ]` for `admin`/`editor` syncing `comments.is_resolved`), and (2) Cross-Workstream Blockers (`severity DESC, opened_at ASC`).

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/comments-followup.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/app/(app)/blockers src/components/blockers src/components/comments tests/unit/comments-followup.test.tsx` then `git commit -m "feat(blockers,comments): add Blockers/Action Items hub and internal-safe Follow-up Flag composer"`

---

### Task 11: Admin Settings (`/settings`), Self-Service Account TOTP 2FA (`/account`) & Deployment / 7-Day Resume Runbook

**Owner:** `@spec-architect` (Wave 2)
**Files:**
- Create: `src/app/(app)/settings/page.tsx`, `src/app/(app)/account/page.tsx`
- Create: `src/components/settings/workspace-settings-form.tsx`, `src/components/settings/team-management-panel.tsx`, `src/components/settings/totp-mfa-card.tsx`
- Create: `docs/deployment-runbook.md`
- Test: `tests/unit/settings-admin.test.tsx`

**Interfaces:**
- Consumes: `/api/admin/users/*`, `/api/admin/export-backup`, `updateWorkspaceSettingsAction`, `updateOwnProfileAction` (Task 7); `createBrowserSupabaseClient()` MFA APIs (Task 1); `WorkspaceSettingsRow`, `ProfileRow` (Task 1).
- Produces:
  - `admin`-only `/settings` console (Workspace Identity, Option A Zero-SMTP Invite/Reset one-time copy modal, `is_active` instant deactivation toggle, JSON backup download)
  - All-role `/account` page (own `full_name`, `default_view`, password update, optional TOTP 2FA QR enrollment)
  - `docs/deployment-runbook.md` (Vercel Hobby + Supabase Free setup, Option A Supabase Auth toggles, Windows OneDrive non-synced clone guide, 1-click Supabase 7-day holiday pause resume procedure)

- [ ] **Step 1: Write failing Settings Option A link-copy & zero-Option-B test**

```tsx
// tests/unit/settings-admin.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TeamManagementPanel } from '@/components/settings/team-management-panel';

describe('Admin Settings Option A Zero-SMTP Link Copy', () => {
  it('displays one-time Teams/LINE copy link modal and contains zero SMTP/Email OTP controls', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ userId: 'u2', activationUrl: 'https://cadence.vercel.app/auth/accept-invite?token_hash=abc&type=invite' }),
    }));
    render(<TeamManagementPanel initialProfiles={[]} currentAdminId="u1" />);
    expect(screen.queryByText(/SMTP|Email OTP|Magic Link/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/อีเมล/i), { target: { value: 'manager@example.local' } });
    fireEvent.change(screen.getByLabelText(/ชื่อ-นามสกุล/i), { target: { value: 'Manager' } });
    fireEvent.click(screen.getByRole('button', { name: /สร้างลิงก์เชิญสมาชิกใหม่/i }));
    await waitFor(() => expect(screen.getByText(/\/auth\/accept-invite\?token_hash=abc/)).toBeTruthy());
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/settings-admin.test.tsx`
Expected: FAIL — `TeamManagementPanel` not found.

- [ ] **Step 3: Implement `/settings`, `/account`, Settings components & `docs/deployment-runbook.md`**

- `WorkspaceSettingsForm`: Edits `workspace_name`, `weekly_meeting_day`, `default_mask_aliases`; displays `viewer_default_landing` as locked read-only policy (`Latest Published Snapshot + 1-click Live tab`).
- `TeamManagementPanel`: Creates invites via `POST /api/admin/users/invite`, renders one-time Teams/LINE copy modal, `[สร้างลิงก์รีเซ็ตรหัสผ่าน]`, and `is_active` toggle (disabling deactivation on last active admin).
- `TotpMfaCard` (mounted on `/account` for ALL roles): Enrolls/verifies/unenrolls TOTP authenticator via `supabase.auth.mfa.*`.
- `docs/deployment-runbook.md`: Thai+English operational guide covering Supabase Auth Option A toggles (`Allow new users to sign up = OFF`, `Minimum password length = 12`, Custom SMTP = OFF), migrations + `bootstrap-admin.ts` + `seed.sql`, Vercel Hobby env vars, Windows OneDrive non-synced clone (`D:\dev\cadence`), and 1-click Supabase 7-day holiday pause resume steps.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/settings-admin.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/app/(app)/settings src/app/(app)/account src/components/settings docs/deployment-runbook.md tests/unit/settings-admin.test.tsx` then `git commit -m "feat(settings,docs): add Admin Settings, self-service TOTP 2FA account page, and deployment runbook"`

---

## Wave 3 — Parallel Composite Workspaces (2 Tasks, Zero Overlap, All Leaf Modules Ready)

### Task 12: Weekly Review (`/weekly` & `/weekly/[weekKey]`) — Viewer Option A Landing, View Switcher & Snapshot Workflow

**Owner:** `@ui-designer` (Wave 3)
**Files:**
- Create: `src/app/(app)/weekly/page.tsx`, `src/app/(app)/weekly/[weekKey]/page.tsx`
- Create: `src/components/weekly/weekly-landing.ts`, `src/components/weekly/week-selector.tsx`, `src/components/weekly/weekly-review-view.tsx`, `src/components/weekly/workstream-health-grid.tsx`, `src/components/weekly/weekly-diff-columns.tsx`, `src/components/weekly/followup-banner.tsx`, `src/components/weekly/snapshot-draft-controls.tsx`
- Test: `tests/unit/weekly-review.test.tsx`

**Interfaces:**
- Consumes: `useMeetingMode`, UI primitives (Task 6); `buildLiveWeeklyDiff`, `resolveFeaturedDeliverables`, `formatCycleEntityLabel`, `getSelectableDraftWeeks` (Task 5); `signAuthorizedDeliverablePaths`, `prepareWeeklyDraftAction`, `publishWeeklySnapshotAction`, `updatePublishedNotesAction`, `resolveActionItemAction` (Task 7); `get_team_roster()` (Task 2); `<SignedDeliverableImage />` & `<BeforeAfterSlider />` (Task 8); `<RoutineConsistencyStrip />` & `<CycleMatrixTab />` (Task 9); `<CommentsThread />` (Task 10).
- Produces:
  - `resolveWeeklyLandingTarget(opts: { role: UserRole; modeParam?: string; latestPublishedWeekKey: string | null }): { kind: 'live' } | { kind: 'snapshot'; weekKey: string }` in `src/components/weekly/weekly-landing.ts` *(kept out of `page.tsx` for Next.js 15 App Router route export validation)*
  - `<WeeklyReviewView mode snapshot internalNotes liveData profile roster actionItems comments signedUrls />`

- [ ] **Step 1: Write failing tests for Viewer Option A Landing (`T-17`), Executive/Operational diff & routine escalation**

```tsx
// tests/unit/weekly-review.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { resolveWeeklyLandingTarget } from '@/components/weekly/weekly-landing';
import { WeeklyDiffColumns } from '@/components/weekly/weekly-diff-columns';

describe('Weekly Review Landing (Option A Locked / T-17) & Diff', () => {
  it('lands viewer on latest published snapshot by default and falls back to Live when none published', () => {
    expect(resolveWeeklyLandingTarget({ role: 'viewer', latestPublishedWeekKey: '2026-W50' }))
      .toEqual({ kind: 'snapshot', weekKey: '2026-W50' });
    expect(resolveWeeklyLandingTarget({ role: 'viewer', modeParam: 'live', latestPublishedWeekKey: '2026-W50' }))
      .toEqual({ kind: 'live' });
    expect(resolveWeeklyLandingTarget({ role: 'viewer', latestPublishedWeekKey: null }))
      .toEqual({ kind: 'live' });
    expect(resolveWeeklyLandingTarget({ role: 'admin', latestPublishedWeekKey: '2026-W50' }))
      .toEqual({ kind: 'live' });
  });

  it('escalates completed_with_issues routine run into Blockers column and renders carry-over pill', () => {
    render(
      <WeeklyDiffColumns
        completed={[]}
        activeTasks={[{ id: 't1', title: 'Active task', status: 'in_progress', carry_over_count: 1, workstream_name: 'Procurement' } as any]}
        blockers={[]}
        routineAnomalies={[{ id: 'r1', workstream_name: 'Procurement Dashboard', week_key: '2026-W51', notes: 'พบ Vendor ชื่อซ้ำ 3 ราย' }]}
        viewMode="operational"
      />
    );
    expect(screen.getByText(/พบ Vendor ชื่อซ้ำ 3 ราย/)).toBeTruthy();
    expect(screen.getByText('ค้าง 1W')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/weekly-review.test.tsx`
Expected: FAIL — `weekly-landing` and `WeeklyDiffColumns` not found.

- [ ] **Step 3: Implement Weekly Review routes and components**

- `/weekly/page.tsx`: Calls `resolveWeeklyLandingTarget`; for `viewer` landing on Latest Published renders `#EEF2F6` context strip with 1-click `[เปิด Live สัปดาห์นี้ →]` (`/weekly?mode=live`); for `viewer` on `/weekly/[weekKey]` requesting a `draft` or unknown week, quietly redirects to `/weekly` without disclosing draft existence. Resolve live colleague names via `get_team_roster()`.
- `WeeklyReviewView`: Renders Follow-up Banner (`action_items` where `status='open'`), Weekly Headline, 4-column Workstream Health Grid (Procurement 4-week mini-strip & Partnership aggregate readiness pill), Deliverables Strip (Executive: `resolveFeaturedDeliverables` on snapshots / `is_featured` on Live; Operational: all week deliverables), Operational Cadence Accordion (Operational View only), 3-column Weekly Diff (including escalated `completed_with_issues` routines), and `<CommentsThread />`.
- `SnapshotDraftControls` (`admin`/`editor` outside Meeting Mode): `[เตรียมสรุปรอบสัปดาห์]` week picker (current or previous unpublished ISO week), Draft banner (`[Preview Meeting Mode]`, `[อัปเดตข้อมูลล่าสุดเข้า Draft]`, `[เผยแพร่และปิดรอบสัปดาห์]` confirmation modal showing exact done/carry-over/blocker counts), and Published `[แก้ไขหมายเหตุหลังเผยแพร่]` drawer editing only `headline`, `featured_deliverable_ids`, and `snapshot_internal_notes.notes`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/weekly-review.test.tsx`
Expected: PASS (2/2 tests green).

- [ ] **Step 5: Commit**

Run: `git add src/app/(app)/weekly/page.tsx src/app/(app)/weekly/[weekKey]/page.tsx src/components/weekly/weekly-landing.ts src/components/weekly/week-selector.tsx src/components/weekly/weekly-review-view.tsx src/components/weekly/workstream-health-grid.tsx src/components/weekly/weekly-diff-columns.tsx src/components/weekly/followup-banner.tsx src/components/weekly/snapshot-draft-controls.tsx tests/unit/weekly-review.test.tsx` then `git commit -m "feat(weekly): implement Weekly Review, Viewer Option A landing, and snapshot draft/publish UI"`

---

### Task 13: Workstreams Portfolio, Milestones/Tasks (`Backlog` Split) & Issues/Blockers Workspace

**Owner:** `@domain-planner` (Wave 3)
**Files:**
- Create: `src/app/(app)/workstreams/page.tsx`, `src/app/(app)/workstreams/[slug]/page.tsx`
- Create: `src/components/workstreams/workstream-list.tsx`, `src/components/workstreams/workstream-tabs.tsx`, `src/components/workstreams/milestones-tasks-tab.tsx`, `src/components/workstreams/issues-blockers-tab.tsx`
- Test: `tests/unit/workstreams-tasks.test.tsx`

**Interfaces:**
- Consumes: `upsertMilestoneAction`, `upsertTaskAction`, `upsertIssueAction`, `createWorkstreamAction`, `updateWorkstreamAction`, `archiveWorkstreamAction` (Task 7); `get_team_roster()` (Task 2); `useMeetingMode`, `StatusPill`, `CarryOverBadge`, `BlockerAgePill` (Task 6); `<DeliverablesGallery />` (Task 8); `<WeeklyRoutineTab />` & `<CycleMatrixTab />` (Task 9); `<CommentsThread />` (Task 10).
- Produces:
  - Dynamic tabbed `/workstreams/[slug]` workspace driven by `workstreams.enabled_modules`
  - `<MilestonesTasksTab milestones tasks roster canEdit onPromoteFromBacklog />`
  - `<IssuesBlockersTab issues roster canEdit />`

- [ ] **Step 1: Write failing tests for `Backlog` separation & 1-click promote to `todo`**

```tsx
// tests/unit/workstreams-tasks.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MilestonesTasksTab } from '@/components/workstreams/milestones-tasks-tab';

describe('Workstreams Milestones, Backlog Split & Issues', () => {
  it('separates Backlog into its own section with 0 carry-over badges and 1-click promote to todo', () => {
    const promoteSpy = vi.fn();
    render(
      <MilestonesTasksTab
        milestones={[]}
        roster={[]}
        tasks={[
          { id: 't1', title: 'Active PO Task', status: 'in_progress', carry_over_count: 2, visibility: 'leadership_visible' } as any,
          { id: 't2', title: 'Future Lead Time Roadmap', status: 'backlog', carry_over_count: 0, visibility: 'leadership_visible' } as any,
        ]}
        canEdit={true}
        onPromoteFromBacklog={promoteSpy}
      />
    );
    expect(screen.getByText('ค้าง 2W')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /ดึงเข้าสัปดาห์นี้/ }));
    expect(promoteSpy).toHaveBeenCalledWith('t2');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/workstreams-tasks.test.tsx`
Expected: FAIL — `MilestonesTasksTab` not found.

- [ ] **Step 3: Implement Workstreams index, tabbed detail workspace, Milestones/Tasks & Issues tabs**

- `/workstreams`: 2-column editorial grid of `active`/`maintenance` workstreams (toggle for `archived`), drag-handle `sort_order` reordering (`admin`/`editor`), `[+ สร้าง Workstream ใหม่]` (`admin`/`editor`), archive/delete restricted strictly to `admin`.
- `/workstreams/[slug]`: Dynamically renders tabs from `enabled_modules` (`Overview & Deliverables` mounting `<DeliverablesGallery />` + `<CommentsThread />`, `Milestones & Tasks`, `Issues & Blockers`, plus conditional `<WeeklyRoutineTab />` and `<CycleMatrixTab />`) with per-workstream `enabled_modules` module toggles (`admin`/`editor`). Enforces `useMeetingMode()` when entered in Meeting Mode (hard-unmounting `team_internal` items, rendering read-only controls, supporting `←/→` tab switching and `Shift + ←/→` active workstream switching). Resolves colleague names via `get_team_roster()`.
- `MilestonesTasksTab`: Structurally separates `Current Week & Committed Tasks` (`todo | in_progress | blocked | done`) from `#FAF9F6` `Backlog` frame (`backlog`, zero carry-over badges, `[ดึงเข้าสัปดาห์นี้ →]` promoting `backlog -> todo`).
- `IssuesBlockersTab`: Filterable by status/category/severity, displaying `รอ: {waiting_on}`, `<BlockerAgePill />`, carry-over badge, and inline Resolve drawer capturing `resolution_note`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/workstreams-tasks.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/app/(app)/workstreams src/components/workstreams tests/unit/workstreams-tasks.test.tsx` then `git commit -m "feat(workstreams): add portfolio view, Backlog/Active task split, and Issues tracker"`

---

## Wave 4 — Presentation & Print Layer (`@ui-designer`)

### Task 14: Meeting Mode Hard Privacy Veil & Keyboard Presentation Controls

**Owner:** `@ui-designer` (Wave 4 — sequential before/alongside Task 15)
**Files:**
- Create: `src/components/weekly/meeting-mode-bar.tsx`, `src/components/weekly/meeting-mode-dock.tsx`
- Modify: `src/components/weekly/weekly-review-view.tsx` (mount bar/dock & hard-unmount internal trees when `meetingMode === true`)
- Test: `tests/unit/meeting-mode-privacy.test.tsx`

**Interfaces:**
- Consumes: `useMeetingMode` (Task 6), `projectMeetingSafeView` (Task 5), `WeeklyReviewView` (Task 12).
- Produces:
  - `<MeetingModeBar weekLabel isDraft sectionIndex sectionCount />`
  - `<MeetingModeDock sectionIndex sectionCount onPrev onNext />` (handles `←`/`→`, `A`, `V`, `Esc`)

- [ ] **Step 1: Write failing Meeting Mode Draft privacy veil & Alias Mask tests (RF-4)**

```tsx
// tests/unit/meeting-mode-privacy.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { WeeklyReviewView } from '@/components/weekly/weekly-review-view';

describe('Meeting Mode Draft Hard Privacy Veil (RF-4)', () => {
  it('hard-unmounts team_internal tasks, snapshot_internal_notes, edit controls, and real distributor names on Draft', () => {
    const { container } = render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true} initialMeetingMode={true}>
        <WeeklyReviewView
          mode="snapshot"
          profile={{ role: 'admin', full_name: 'Owner', default_view: 'operational' } as any}
          roster={[]}
          signedUrls={{}}
          snapshot={{
            id: 's1', week_key: '2026-W51', status: 'draft', headline: 'W51 Draft Headline',
            featured_deliverable_ids: [],
            leadership_payload: {
              workstreams: [{
                id: 'w2', slug: 'partnership-dashboard', name: 'Partnership Dashboard',
                status: 'active', health: 'at_risk', current_phase: 'Q4', progress_percent: 60,
                enabled_modules: { milestones: true, issues: true, weekly_routine: false, cycle_matrix: true },
                milestones: [], completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [],
                cycles: [{
                  cycle_id: 'c1', name: 'Q4 2026', stages: [],
                  summary: { total: 1, matched: 1, mismatch: 0, not_checked: 0, ready_for_head: 1, ready_for_meeting: 0, stage_counts: [] },
                  entities: [{ id: 'e1', display_name: 'CONFIDENTIAL_PARTNER_XYZ', alias_code: 'DIST-01', current_stage_id: 'stage_6', reconciliation_status: 'matched', variance_note: 'ok' }],
                }],
              }],
              deliverables: [],
            },
          } as any}
          internalNotes={{ notes: 'SECRET_INTERNAL_PREP_NOTE', internal_payload: { workstreams: [{ active_tasks: [{ id: 'ti1', title: 'SECRET_INTERNAL_TASK' }] }] } } as any}
          actionItems={[]}
          comments={[]}
        />
      </MeetingModeProvider>
    );

    expect(container.innerHTML).not.toContain('SECRET_INTERNAL_PREP_NOTE');
    expect(container.innerHTML).not.toContain('SECRET_INTERNAL_TASK');
    expect(container.innerHTML).not.toContain('CONFIDENTIAL_PARTNER_XYZ');
    expect(screen.getByText('DIST-01')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /เผยแพร่|แก้ไขหมายเหตุ/ })).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/meeting-mode-privacy.test.tsx`
Expected: FAIL — `MeetingModeBar`/`MeetingModeDock` missing or internal notes/controls still mounted.

- [ ] **Step 3: Implement `MeetingModeBar`, `MeetingModeDock` & wire hard-unmount veil in `WeeklyReviewView`**

- Apply `.meeting-mode` root class (projector typography `16.5px` body / `26px` KPI, `--ink-secondary: #44403C`, `32px` section rhythm).
- Hard-unmount `snapshot_internal_notes`, `team_internal` records, and all mutating buttons (`+ Add`, `Edit`, `Delete`, `Publish`, `Edit Published Notes`) before render when `meetingMode === true` (**RF-4**).
- Bind keyboard shortcuts `M` (enter Meeting Mode outside form inputs), `←`/`→` (`scrollIntoView` across the 5 presentation anchors), `A` (Alias Mask), `V` (Executive/Operational), `Esc` (exit Meeting Mode, closing lightbox first), ignoring events inside form inputs.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/meeting-mode-privacy.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/components/weekly/meeting-mode-bar.tsx src/components/weekly/meeting-mode-dock.tsx src/components/weekly/weekly-review-view.tsx tests/unit/meeting-mode-privacy.test.tsx` then `git commit -m "feat(meeting-mode): enforce Draft privacy veil, Alias Mask safety, and projector keyboard navigation"`

---

### Task 15: Print-to-PDF Weekly Brief Route (`/weekly/[weekKey]/print`)

**Owner:** `@ui-designer` (Wave 4)
**Files:**
- Create: `src/app/(app)/weekly/[weekKey]/print/page.tsx`
- Create: `src/components/weekly/print-brief-layout.tsx`, `src/components/weekly/print-toolbar.tsx`
- Test: `tests/unit/print-brief.test.tsx`

**Interfaces:**
- Consumes: `resolveFeaturedDeliverables`, `formatCycleEntityLabel`, `MICROCOPY` (Task 5); `signAuthorizedDeliverablePaths` (Task 7); `StatusPill`, `CarryOverBadge` (Task 6).
- Produces:
  - Server-rendered `/weekly/[weekKey]/print?view=executive|operational&maskAliases=true|false` (`Cache-Control: private, no-store`) supporting `weekKey` as a `published` snapshot, a `draft` snapshot (`admin`/`editor` only, still stripping internal notes; `viewer` redirected to `/weekly`), or `'live'` (`leadership_visible` live state only), invoking `window.print()`.

- [ ] **Step 1: Write failing Print PDF privacy (RF-4), Alias HTML omission, zero-baht check & Thai A4 print (RF-2) tests**

```tsx
// tests/unit/print-brief.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrintBriefLayout } from '@/components/weekly/print-brief-layout';

describe('Print-to-PDF Weekly Brief Privacy (RF-4) & Thai Print Layout (RF-2)', () => {
  it('omits display_name from HTML when maskAliases=true, strips team_internal, renders before_after side-by-side, and has zero financial headers', () => {
    const { container } = render(
      <PrintBriefLayout
        workspaceName="Cadence"
        view="operational"
        maskAliases={true}
        snapshot={{
          week_key: '2026-W51', week_start: '2026-12-14', week_end: '2026-12-20',
          status: 'published', headline: 'สรุปความคืบหน้าผู้จัดจำหน่ายรอบ Q4',
          featured_deliverable_ids: ['d1'],
          leadership_payload: {
            workstreams: [{
              id: 'w2', name: 'Partnership Dashboard', status: 'active', health: 'at_risk',
              current_phase: 'Q4', progress_percent: 60,
              completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [],
              cycles: [{
                name: 'Q4 2026', stages: [],
                summary: { total: 1, matched: 0, mismatch: 1, not_checked: 0, ready_for_head: 0, ready_for_meeting: 0 },
                entities: [{ id: 'e1', display_name: 'SECRET_REAL_DISTRIBUTOR', alias_code: 'DIST-03', current_stage_label: 'กำลังคำนวณ/ตรวจเงื่อนไข', reconciliation_status: 'mismatch', variance_note: 'ผู้จัดจำหน่ายยังไม่ส่งไฟล์ยอดปลายเดือน' }],
              }],
            }],
            deliverables: [{ id: 'd1', title: 'PO Redesign', deliverable_type: 'before_after', image_path: 'w/a.webp', before_image_path: 'w/b.webp', caption: 'หลังปรับปรุง' }],
          },
        } as any}
        signedUrls={{ 'w/a.webp': '/a.webp', 'w/b.webp': '/b.webp' }}
        openActionItems={[]}
      />
    );
    expect(container.innerHTML).not.toContain('SECRET_REAL_DISTRIBUTOR');
    expect(screen.getByText('DIST-03')).toBeTruthy();
    expect(screen.getByText('BEFORE')).toBeTruthy();
    expect(screen.getByText('AFTER')).toBeTruthy();
    expect(container.textContent).not.toMatch(/฿|บาท|Amount|Rebate %/i);
    expect(container.querySelector('.print-brief-root')?.className).toContain('leading-[1.48]');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run tests/unit/print-brief.test.tsx`
Expected: FAIL — `PrintBriefLayout` not found.

- [ ] **Step 3: Implement Print-to-PDF route, toolbar & `@media print` layout**

- Follow `editorial-design-system.md` §5.5 and `workflows-and-seed-spec.md` §3.6 verbatim: `@page { size: A4 landscape; margin: 12mm 14mm; }`, white `#FFFFFF` print background, `line-height: 1.48` Thai diacritic clearance (**RF-2**), `thead { display: table-header-group; }`, `break-inside: avoid`, `.no-print` toolbar (`Executive | Operational`, `Mask Aliases`, `[บันทึกเป็น PDF / พิมพ์]`).
- Handle all 3 `weekKey` modes cleanly: `published` snapshot (all roles), `draft` snapshot (`admin`/`editor` only, still stripping internal data; `viewer` quietly redirected to `/weekly`), and `'live'` (current week `leadership_visible` live state only).
- `view=executive` prints Pages 1–2 (Summary + Featured deliverables via `resolveFeaturedDeliverables` on snapshots / `is_featured` on Live); `view=operational` adds Page 3+ Operational Appendix (Full Diff, Procurement 5-step Routine + 12-week strip, Partnership 7-stage non-financial Matrix).
- Server route NEVER queries `snapshot_internal_notes` or `team_internal` records (even for `admin`/`editor`), and when `maskAliases=true`, strips `display_name` before rendering HTML (**RF-4**).

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run tests/unit/print-brief.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/app/(app)/weekly/[weekKey]/print src/components/weekly/print-brief-layout.tsx src/components/weekly/print-toolbar.tsx tests/unit/print-brief.test.tsx` then `git commit -m "feat(print): add A4 Landscape Print-to-PDF Weekly Brief with alias HTML omission and Thai print rules"`

---

## Wave 5 — Full Verification, Security Matrix & Sign-Off Gate

### Task 16: End-to-End Verification Suite (`T-01`..`T-17`, All 5 Review Focus Checks, Anti-AI Audit & Build Gate)

**Owner:** `@spec-architect` (authors E2E spec) + `@qa-verifier` (strictly read-only audit & execution)
**Files:**
- Create: `tests/e2e/cadence-security-and-workflows.spec.ts`

**Interfaces:**
- Consumes: Complete application from Waves 0–4 running against local/staging Supabase + Next.js production build.
- Produces: Passing full-stack Playwright E2E suite verifying `T-01`..`T-17`, RF-1..RF-5, Anti-AI craft rules, and clean `tsc`/`lint`/`build`.

- [ ] **Step 1: Write Playwright E2E test suite pinning `T-16`, `T-17` & RF-1..RF-5**

```ts
// tests/e2e/cadence-security-and-workflows.spec.ts (exact end-to-end test cases pinned)
// 1. T-17 / RF-1: Public auth.signUp call is rejected; Admin generates invite link -> automated GET/HEAD prefetch hits /auth/accept-invite twice -> human clicks confirm -> sets >=12-char password -> logs in cleanly; second token replay fails.
// 2. T-17 (Viewer Option A): Manager & Head of Procurement sign in -> /weekly lands on Latest Published Snapshot (Manager Operational, Head Executive) -> 1-click Live tab shows strictly leadership_visible items (0 team_internal text in DOM/network).
// 3. RF-3 & RF-4 (Weekly Lifecycle & Meeting Mode Draft): Editor prepares draft -> enters Meeting Mode on Draft (0 internal notes, 0 real distributor names, 0 edit buttons) -> exits & publishes -> carry-over increments ONLY on active/maintenance committed tasks & open issues (backlog unchanged) -> edits published headline while status stays Published.
// 4. RF-4 & RF-2 (Print PDF): /weekly/[weekKey]/print?view=operational&maskAliases=true serves Cache-Control: private, no-store, omits display_name & internal notes from HTML, renders Thai diacritics cleanly, and contains zero baht/financial headers.
// 5. RF-5 (Deliverables): Editor uploads/pastes screenshot -> draws Blur box -> uploads WebP Blob -> private bucket Signed URL loads and auto-refreshes once on mocked 403.
// 6. T-16: /robots.txt returns Disallow: / and /login serves X-Robots-Tag, X-Frame-Options: DENY, Referrer-Policy: no-referrer, and nonce CSP.
```

- [ ] **Step 2: Run full SQL, Unit, Integration, E2E, Anti-AI Static Audit & Production Build Gate**

Run:
1. `npx supabase test db` -> Expected: PASS (`T-01`..`T-15` SQL assertions green)
2. `npm test` -> Expected: PASS (all Vitest unit & integration suites green)
3. `npm run typecheck` -> Expected: PASS (0 TypeScript errors)
4. `npm run lint` -> Expected: PASS (0 ESLint errors)
5. `npm run build` -> Expected: PASS (clean Next.js production build)
6. `npx playwright test` -> Expected: PASS (`T-16`, `T-17`, RF-1..RF-5 green)
7. Anti-AI & Privacy Static Audit (read-only scan over `src/`):
   - Zero emoji codepoints in UI labels/headings/copy
   - Zero `backdrop-filter: blur` / `backdrop-blur` classes on cards/navbars
   - Zero purple/neon gradient classes (`from-purple`, `via-violet`, `bg-gradient-to-`)
   - Zero `signInWithOtp` / `inviteUserByEmail` calls (Option B completely absent)
   - Zero `SUPABASE_SERVICE_ROLE_KEY` imports inside `'use client'` files

- [ ] **Step 3: Commit final E2E suite after `@qa-verifier` sign-off**

Run: `git add tests/e2e/cadence-security-and-workflows.spec.ts` then `git commit -m "test(e2e): add full T-01..T-17 security, privacy, and workflow Playwright verification suite"`

---

## Self-Review Verification Summary

1. **Spec Coverage:** 100% of all 4 specs mapped cleanly across Tasks 1–16 — 15 tables + 9 triggers + RLS + Private Storage (Task 2), 4 atomic RPCs (Task 3), non-confidential Thai+English seed for 4 workstreams + `DIST-01`..`DIST-10` + 5-step Procurement routine (Task 4), Bangkok ISO week / delta / carry-over / alias mask / glossary / Zod (Task 5), Warm Alabaster editorial system + Thai fonts + Supabase pause notice (Task 6), Option A Zero-SMTP Auth + anti-prefetch `/auth/accept-invite` + Admin/Signed-URL APIs + Server Actions (Task 7), Deliverables + Quick Redact WebP Canvas + Before/After slider + auto-refreshing Signed URLs (Task 8), Procurement Routine + 12-week strip + Partnership 7-stage non-financial Matrix + `clone_cycle` (Task 9), Blockers hub + internal-safe Comments Follow-up Flag (Task 10), Admin Settings + all-role `/account` TOTP 2FA + Deployment/7-day Resume Runbook (Task 11), Weekly Review + Viewer Option A landing (Task 12), Workstreams + `Backlog`/Active split + Issues (Task 13), Meeting Mode Draft hard privacy veil + keyboard nav (Task 14), A4 Landscape Print PDF (Task 15), and `T-01`..`T-17` + RF-1..RF-5 E2E/Build Gate (Task 16).
2. **Step Scan:** Every task uses strict TDD (`failing test -> run fail -> minimal implementation with exact signatures & pinned spec values -> run pass -> commit`) with zero vague placeholders (`TBD`, "handle edge cases").
3. **Type & Interface Consistency:** `Consumes`/`Produces` signatures match 1:1 across Waves 0, 1A, 1B, 2, 3, 4, and 5 (`SnapshotPayloadV1`, `featured_deliverable_ids`, `ensure_weekly_routine_run`, `signAuthorizedDeliverablePaths`, `POST /api/deliverables/signed-urls`, `get_team_roster()`, `AcceptInviteCard`, `resolveWeeklyLandingTarget`, `formatCycleEntityLabel`, `SignedDeliverableImage`, `CommentsThread`, `MeetingModeProvider`). Strict bottom-up wave ordering (including Wave 1A → Wave 1B) eliminates every intra-wave import race.
4. **Review Focus Coverage:** All 5 high-risk failure modes (`RF-1`..`RF-5`) have explicit failing tests pinned inside their owning tasks (Tasks 2, 3, 5, 6, 7, 8, 10, 14, 15, 16).
5. **Proportion:** Concise ~1,262 lines (~28.5% of the 4,430-line spec suite — exact interfaces, pinned values, and test assertions only; zero full-code dumps, zero TBDs).
