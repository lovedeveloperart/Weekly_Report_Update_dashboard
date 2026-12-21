# Design Specification: Internal Team Work-Tracking & Weekly Executive Review Dashboard

- **Working Title**: Cadence *(designer call — rename anytime)*
- **Date**: 2026-12-21
- **Status**: Ready for User Approval
- **Project Size**: Full Project (Greenfield Full-Stack Web Application)
- **Selected Stack**: Next.js (App Router, TypeScript) + Supabase (PostgreSQL, Auth, Private Storage, RLS) + Vercel (Free Tier — strictly 2 cloud accounts, $0/month)
- **Companion Specialist Blueprints** *(all cross-audited 1:1 with this Master Spec)*:
  - **PostgreSQL Schema, RLS, Atomic RPCs & Security**: [2026-12-21-db-rls-security-blueprint.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md)
  - **Editorial Design System, Anti-AI Craft Charter & Screen Wireframes**: [2026-12-21-editorial-design-system.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-editorial-design-system.md)
  - **Operational State Machines, Seed Data, Thai+English Microcopy & Phase 2 Build Plan**: [2026-12-21-workflows-and-seed-spec.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-workflows-and-seed-spec.md)

---

## 1. Intent & The Why

A small internal data/analytics team (Project Owner + Business Analyst, extensible to additional teammates) manages four concurrent company dashboard workstreams with very different operational rhythms: active data modeling and weekly Thai data cleaning, live quarterly partner rebate reconciliation across 10+ distributors, 10+ years of historical IT asset ownership data, and active subcontracting dashboard development.

Currently, the team prepares manual presentation slides every week to report status to their **Manager** and escalate high-level readiness to the **Head of Procurement**. Leadership strongly prefers seeing tangible visual progress ("เห็นชิ้นงานหรือภาพ") over verbal updates, and the team needs a durable way to look back week-by-week to see exactly what was completed, what slipped, what got fixed, and what was blocked in any prior week.

This application replaces manual weekly slide decks with a single, cohesive, visually crafted web workspace used both for day-to-day team follow-up and live weekly executive review meetings.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Replace Weekly Slides with Historical Snapshots**: Capture and freeze immutable weekly check-in snapshots (e.g., `2026-W51`) so the team and leadership can flip back through past weeks cleanly, while unfinished items automatically carry forward with visible carry-over counts (`ค้างมา X สัปดาห์`).
2. **Make Progress Visibly Tangible**: Pair structured workstream health and weekly diffs (`ทำอะไรเสร็จ / แก้อะไร / ติดอะไร รอใคร`) with a visual deliverables gallery (latest screenshots, interactive Before/After comparisons, and direct links to live Power BI / SharePoint files).
3. **Serve Two Leadership Layers Without Friction**: Support both **Manager** (operational detail) and **Head of Procurement** (high-level executive view) via an explicit **Executive View / Operational View** switcher, a clean screen-share **Meeting Mode**, and DB-enforced separation between `Team Internal` working notes and `Leadership Visible` updates.
4. **Track Real Operational Cadences**: Provide dynamic, modular workstreams seeded with the team's 4 real dashboards, supporting optional per-workstream modules for **Weekly Routine Logs** (Procurement Thai vendor cleaning before scheduled refresh) and **Periodic / Cycle Matrices** (Partnership quarterly distributor stage pipeline & non-financial reconciliation verification).
5. **Protect Confidentiality by Construction**: Provide client-side **Quick Blur / Redact** before any screenshot leaves the browser, store images in private authenticated storage, and allow 1-click **Export Weekly Brief (PDF)** for forwarding into Teams/email.
6. **Zero Infrastructure Footprint on Company IT**: Run independently on personal Private Cloud Free Tier ($0/month, no credit card required) with strict invite-only access.

### Non-Goals
- **No Raw Business or Financial Data**: Never store SAP/SQL records, PO numbers or amounts, vendor master data, distributor Excel files, or monetary purchase/rebate figures. Exact baht-level reconciliation for Partnership remains strictly in the owner's own Excel file inside company storage.
- **No Corporate IT / SSO Integration**: Do not require company servers, VMs, firewall rules, or Microsoft Entra ID app registration ("ทำใช้เอง อย่าให้กระทบเกี่ยวกับบริษัท").
- **No Live Power BI / Data Warehouse Embeds**: The app tracks work progress, visual snapshots, and external links — it does not connect to SAP, SQL Server, or Power BI REST APIs.
- **No Heavy Agile/Jira Bloat**: No story points, burndown velocity charts, or real-time team chat replacement.

### Anti-Goals (Failure Modes to Explicitly Avoid)
- **Generic AI-Generated Look**: Purple/blue neon gradients, heavy glassmorphism, emoji-stuffed headings, fake decorative sparklines, or crowded SaaS card grids. The UI must feel calm, deliberate, editorial, and presentation-grade.
- **Accidental Internal Leakage**: Showing `Team Internal` notes to Viewers (via API leak or accidentally while screen-sharing in Meeting Mode), exposing screenshots via guessable public URLs, or allowing search engines to index the site.
- **High Weekly Maintenance Friction**: If updating weekly status and publishing a snapshot takes more effort than making slides, adoption fails. Routine updates and weekly snapshot drafting must stay fast (< 5 minutes).

---

## 3. Hard Constraints

### Security & Privacy
- **Invite-Only Authentication (Option A — Locked)**: Public sign-up is strictly disabled at the Supabase Auth layer. Authentication uses **Email + Password (+ optional TOTP 2FA) ONLY** — zero custom SMTP, NO Magic Link, NO Email OTP — keeping infrastructure strictly at **2 free cloud accounts (Vercel + Supabase)**. Only `admin` users can create/invite accounts in `/settings`, generating a one-time **anti-prefetch safe** setup or password-reset link (`/auth/accept-invite?token_hash=...&type=invite|recovery`) copied manually and sent via Microsoft Teams or LINE (static `GET` confirmation page prevents Teams/LINE bots and Microsoft Defender Safe Links from burning single-use tokens).
- **Database-Enforced Visibility (RLS)**: PostgreSQL Row-Level Security enforces RBAC (`admin`, `editor`, `viewer`), instant deactivation via `profiles.is_active`, non-sensitive roster lookup via `get_team_roster()` (no email exposure to viewers), and content visibility (`team_internal` vs `leadership_visible`, `draft` vs `published`, isolated `snapshot_internal_notes`). Frontend filtering alone is never trusted.
- **Private Image Storage + Client-Side Redaction**: All uploaded screenshots live in a private Supabase Storage bucket (`deliverables`, `public = false`, WebP/PNG only — SVG forbidden) with **zero direct Storage `SELECT` for `viewer`**. Images are served exclusively via server-side RLS-authorized, short-lived Signed URLs (15-minute TTL, `Cache-Control: private, no-store`). Redaction/blurring MUST execute client-side on an HTML5 Canvas **before** upload so unredacted bytes never reach cloud storage.
- **Zero Financial Figures**: The entire schema and Partnership Cycle Matrix explicitly exclude monetary/baht columns; Partnership stores only 7-stage progression, non-financial reconciliation status (`not_checked | matched | mismatch`), verification metadata, and qualitative notes.
- **Non-Indexable & Hardened Headers**: `robots.txt` disallows all paths (`Disallow: /`); HTTP responses include `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, HSTS, and a strict nonce-based Content Security Policy.

### Budget & Runtime
- **$0/month Free Tier**: Vercel Hobby + Supabase Free (500 MB Postgres DB, 1 GB Private Storage, 50k MAU). Zero credit card required.
- **Supabase 7-Day Inactivity Caveat**: Free-tier Supabase projects pause after 7 consecutive days of zero activity. Normal weekly meetings keep it active automatically; documentation will include the 1-click resume procedure for long company holidays (e.g., Songkran / New Year).
- **Local Dev & OneDrive Note**: The active workspace lives inside OneDrive (`d:\OneDrive - Benchachinda Group\follow up by week task`). Because `node_modules/` and `.next/` cause OneDrive sync lock contention on Windows, the builder/setup guide should document either keeping the local dev clone outside OneDrive (with specs/docs synced via GitHub) or keeping `.gitignore` clean and configuring local build hygiene cleanly.

### Language & Calendar
- **UI Language**: **Thai + English Hybrid** — Thai for navigation, labels, explanations, and team notes; crisp standard English operational terms where natural (`Workstream`, `Milestone`, `Blocker`, `Weekly Snapshot`, `Reconciliation`, `Meeting Mode`, `Executive View`, `Operational View`).
- **Weekly Cycle & Timezone**: Standard ISO **Monday–Sunday** weeks calculated in **`Asia/Bangkok` (`UTC+07:00`)** using ISO week-year (`IYYY-"W"IW`, e.g., `2026-W51 · 14–20 ธ.ค. 2026`), with a configurable weekly meeting day in Settings (default Friday, `5`) used for "ready to summarize this week" indicators and overdue nudges.

---

## 4. Approaches Considered & Selected

Three zero-cost Private Cloud architectures were evaluated against the team's requirements:

| Approach | Architecture | Key Trade-offs |
|---|---|---|
| **Approach 1 (Selected)** | **Next.js (App Router) + Supabase (Postgres + Auth + Private Storage + RLS) + Vercel** | **Pros:** $0/mo with zero credit card, strictly **2 cloud accounts** (Vercel + Supabase; zero SMTP vendor), built-in Invite-Only Auth (Email + Password + optional TOTP 2FA + Zero-SMTP anti-prefetch invite link copy), native Postgres RLS enforcing `Team Internal` vs `Leadership Visible` at DB layer, built-in Private Storage Signed URLs, fastest to maintain by a 1-person owner.<br>**Cons:** Supabase Free pauses after 7 days of total inactivity (mild holiday inconvenience; 1-click restore). |
| **Approach 2** | Next.js + Neon Serverless Postgres + Drizzle ORM + Better Auth + Private Storage (R2/Blob) + Resend on Vercel | **Pros:** Auto-wakes with zero 7-day pause; zero vendor lock-in for easy future migration to an internal company server.<br>**Cons:** 3–4 separate cloud accounts to configure and maintain; RBAC and visibility guards must be maintained entirely in application code rather than DB-level RLS + turnkey Auth/Storage. |
| **Approach 3** | Cloudflare Full-Stack (Workers + D1 SQLite + R2 10 GB + Cloudflare Zero Trust Access) | **Pros:** Single cloud vendor, never pauses, 10 GB image storage, enterprise OTP perimeter via Zero Trust Access.<br>**Cons:** R2 requires credit card verification; Workers local dev/debugging on Windows is heavier; no DB-level RLS. |

**Decision**: The user selected **Approach 1 (Next.js + Supabase + Vercel)** for minimal operational overhead, zero credit card requirement, and turnkey database-enforced security.

---

## 5. Users, Roles, Visibility & View Modes

### Roles & Permissions

| Capability | `admin` (Owner) | `editor` (BA / Team) | `viewer` (Manager / Head of Procurement) |
|---|---|---|---|
| View `leadership_visible` items & `published` snapshots | Yes | Yes | Yes |
| View `team_internal` items & `draft` snapshots | Yes | Yes | **No (blocked by RLS)** |
| Create/edit workstreams, tasks, milestones, issues, deliverables, routines, cycles | Yes | Yes | No |
| Archive/delete workstreams | Yes | No *(designer call)* | No |
| Create/publish weekly snapshots & edit post-publish editorial notes | Yes | Yes | No |
| Add comments & raise Follow-up Action Items | Yes | Yes | Yes (`leadership_visible` only) |
| Edit/delete own comments | Yes | Yes | Yes |
| Invite users, change roles, manage Workspace Settings | Yes | No | No |

Each `viewer` profile also stores `viewer_tier` (`manager | head_of_procurement`) and `default_view` (`operational | executive`):
- **Manager** defaults to `Operational View` (can switch to `Executive View` in 1 click).
- **Head of Procurement** defaults to `Executive View` (can switch to `Operational View` in 1 click).
- **Admin / Editor** default to `Operational View` and always land on `Live` (`/weekly`).
- **Viewer Mid-Week Landing (Option A — Locked)**: When a `viewer` (Manager or Head of Procurement) opens `/weekly`, the app defaults to the **Latest Published Snapshot** (curated, reviewed weekly brief) with a prominent 1-click **`Live (สัปดาห์ปัจจุบัน)`** tab showing strictly `leadership_visible` live mid-week progress (falling back to `Live` automatically only on Day 1 when zero published snapshots exist).

### View Modes
1. **Operational View**: Complete working clarity — all active & maintenance workstreams, milestone progress, active committed tasks (`todo | in_progress | blocked | done`, separated cleanly from `backlog`) with carry-over badges, bug/blocker log with `waiting_on` and age in days, weekly routine runs + 12-week strip, cycle matrix rows, and all visual deliverables.
2. **Executive View**: High-signal boardroom summary — workstream health & % progress cards, executive headline, featured visual deliverables (latest screenshots / Before-After), major blockers & decisions needed, and aggregate cycle readiness (e.g., `พร้อมส่ง Head 3/10 เจ้า · Matched 5 · Mismatch 2 · รอตรวจ 3`), hiding routine checklists and granular subtasks.
3. **Meeting Mode** *(1-click screen-share safety toggle)*:
   - Available to any logged-in user; intended for live weekly meetings.
   - Collapses navigation rail (`0px`) and removes all edit/create/delete/publish/admin controls from the DOM.
   - **Hard Safety Rule (Live, Published, AND Draft Preview)**: Completely unmounts ALL `team_internal` items and `snapshot_internal_notes` (both `notes` and `internal_payload`) before render — **even when an `admin` or `editor` rehearses or presents a `draft` snapshot** — preventing accidental leakage during screen-sharing.
   - Provides a 1-click **Mask Aliases** toggle (`A` key; switches Partnership Distributor names to `alias_code`, e.g., `DIST-01`, with zero real-name hover tooltip leakage) and bumps body typography/contrast for 1080p TV/projector viewing.
   - Supports keyboard navigation (`← / →` sections/tabs, `A` Alias Mask, `V` View toggle, `Esc` exit).

---

## 6. Information Architecture & Core Modules

### Primary Navigation
1. **Weekly Review** *(Home / Default Route `/weekly`)* — Live current week or any historical week snapshot.
2. **Workstreams** (`/workstreams` & `/workstreams/[slug]`) — Portfolio list and individual project workspaces.
3. **Deliverables Gallery** (`/deliverables`) — Cross-workstream visual proof feed, Before/After viewer, Quick Blur uploader.
4. **Blockers & Action Items** (`/blockers`) — Cross-workstream blockers (`รอใคร / ค้างกี่วัน`) + leadership follow-up action items.
5. **Settings & Team** (`/settings`, `admin` only) — Invite users, assign roles/tiers, set weekly meeting day, export JSON metadata backup.

### Seeded Workstreams (Dynamic & Modular)
The system supports creating, editing, reordering, and archiving workstreams dynamically. On initial setup, 4 real workstreams are seeded:

| Workstream | Initial Status | Default Enabled Modules | Purpose & Context |
|---|---|---|---|
| **Procurement Dashboard** | Active Dev + Weekly Routine | Milestones & Tasks, Issues & Blockers, **Weekly Routine Log**, Deliverables | Daily SAP PO → SQL pipeline; Dimension Star Schema & Vendor Dim table; weekly manual Thai vendor-name cleaning before scheduled refresh. |
| **Partnership Dashboard** | Live + Quarterly Peak | Milestones & Tasks, Issues & Blockers, **Periodic / Cycle Matrix**, Deliverables | Quarterly/annual partner rebate cycle across 10+ distributors with distinct terms; reporting chain: Team → Manager → Head of Procurement → Partner Meetings. |
| **IT Asset Data Dashboard** | Maintenance / Historical | Milestones & Tasks, Issues & Blockers, Deliverables *(Routine/Matrix toggleable)* | 10+ years of IT hardware & software ownership tracking. |
| **Sub-contract Dashboard** | Active Dev | Milestones & Tasks, Issues & Blockers, Deliverables *(Routine/Matrix toggleable)* | Construction procurement / subcontracting dashboard currently in development. |

### Module 1: Milestones & Tasks
- **Milestones**: Named project phases with target date, status (`planned | in_progress | completed`), and progress `%` (auto-calculated by trigger from linked tasks when `manual_progress = false`, or manual override when `manual_progress = true`).
- **Tasks**: `title`, `description`, `status` (**`backlog | todo | in_progress | blocked | done`**), `owner_id`, `milestone_id` (optional), `due_date`, `completed_at`, `carry_over_count`, `last_carried_week_key`, `captured_in_snapshot_id`, `visibility` (`team_internal | leadership_visible`).
  - **Strict `backlog` vs. Weekly Committed Separation**: Tasks in `backlog` represent future roadmap work — they appear in a dedicated Backlog section on `/workstreams/[slug]` with 1-click promotion to `todo`, NEVER appear in the Weekly Diff, and NEVER increment `carry_over_count`.

### Module 2: Issues & Blockers
- Tracks bugs, data-quality anomalies, scope changes, and external dependencies.
- Fields: `title`, `description`, `category` (`bug | data_quality | dependency | scope_change`), `severity` (`low | medium | high | critical`), `waiting_on` (e.g., `IT`, `Distributor`, `Procurement User`, `Internal`), `status` (`open | in_progress | resolved`), `owner_id`, `opened_at` (UI computes live age in Bangkok days: `เปิดวันนี้` / `ค้าง X วัน`), `resolved_at`, `resolution_note`, `carry_over_count`, `last_carried_week_key`, `captured_in_snapshot_id`, `visibility`.

### Module 3: Weekly Routine Log *(Pre-enabled on Procurement Dashboard)*
- **Routine Template** (configurable per workstream): Ordered list of checklist steps (seeded for Procurement with 5 Thai vendor-cleaning steps before Scheduled Refresh).
- **Weekly Routine Run**: One record per `(template_id, week_key)`, auto-ensured on access (`ensure_weekly_routine_run`) by copying a self-contained snapshot of template steps into `step_states` so editing templates NEVER breaks historical runs. Records per-step tick state, performer, completion timestamp, overall status (`pending | completed | completed_with_issues | skipped`), and anomaly notes (required for `completed_with_issues` / `skipped`).
- **Escalation & Consistency Strip**: Runs marked `completed_with_issues` automatically escalate into the Weekly Diff Blockers column (with 1-click promote to `issues`), paired with a discrete 12-week horizontal status grid (no decorative charts).

### Module 4: Periodic / Cycle Matrix *(Pre-enabled on Partnership Dashboard)*
- **Cycle Definitions**: Named recurring cycles per workstream (seeded with `Q4 2026`, plus `Annual 2026`, `Q1 2027`, etc.) with 7 ordered **Stages** (`stage_1`..`stage_7`, with `stage_6` & `stage_7` flagged `counts_as_ready_for_head = true`):
  - `1. รอไฟล์ Excel` → `2. ได้รับไฟล์` → `3. กำลังคำนวณ/ตรวจเงื่อนไข` → `4. ตรวจทานแล้ว` → `5. ส่ง Manager` → `6. ส่ง Head of Procurement` → `7. พร้อมเข้า Partner Meeting`.
- **Cycle Entities (Rows)**: Seeded with 10 anonymized placeholder distributors (`DIST-01`..`DIST-10` — zero confidential names or financial values; Owner fills real labels anytime). Each row stores:
  - `display_name` AND `alias_code` (`DIST-01`) — toggled via **Mask Aliases** (defaults ON via `workspace_settings.default_mask_aliases = true`; masked mode omits `display_name` from visible UI, hover tooltips, AND Print PDF HTML text layer).
  - `current_stage_id` (interactive 7-dot stepper/dropdown with soft confirmation if promoting to Stage 5–7 while `not_checked` or `mismatch`).
  - **Non-Financial Reconciliation Check**: `reconciliation_status` (`not_checked | matched | mismatch`), `last_checked_at`, `checked_by`, and qualitative `variance_note` (required when `mismatch` — **zero baht/financial columns**).
  - `owner_id`, `due_date`, `external_link` (optional company OneDrive/Excel link), `visibility`.
- **Summary Header**: Live stage distribution hairline bar + crisp counts (`10 เจ้า · พร้อมส่ง Head 3/10 · Matched 5 · Mismatch 2 · รอตรวจ 3`).
- **Clone Cycle (`clone_cycle`)**: Atomic 1-click "Start Next Quarter" copies stages and entity roster (`display_name`, `alias_code`, `owner_id`, `visibility`, `sort_order`) into a new active cycle reset to Stage 1, `not_checked`, `variance_note = NULL`, `external_link = NULL`, and `NULL` audit timestamps while keeping the prior cycle readable in history. *(Designer call)*

### Module 5: Weekly Check-in Snapshot & History
1. **Live Week Mode** (`/weekly`): Aggregates real-time state across `active` & `maintenance` workstreams (excluding `archived` and `backlog` tasks) — workstream cards, uncaptured completed/resolved items (`captured_in_snapshot_id IS NULL`), active/carry-over items, open blockers + escalated routine anomalies, this week's routine runs, active cycle matrix summary, newly added deliverables, and open Action Items from previous meetings.
2. **Draft & Safe Meeting Preview Flow (`prepare_weekly_draft(week_key)`)**:
   - Admin/Editor clicks **"เตรียมสรุปรอบสัปดาห์ (Prepare Draft)"** and may select either the **current ISO week** OR the **immediately preceding unpublished ISO week** (e.g., Monday morning catch-up). Re-preparing refreshes staged payloads without wiping typed `headline`, `snapshot_internal_notes.notes`, or featured deliverable picks.
   - Team writes the concise **Weekly Headline**, picks `featured_deliverable_ids`, adds private prep notes in `snapshot_internal_notes` (inaccessible to `viewer`), and may rehearse or present the **Draft live in Meeting Mode** safely (all `team_internal` items and `snapshot_internal_notes` are hard-unmounted).
3. **Publish & Close Week (`publish_weekly_snapshot(snapshot_id)`) — Atomic SQL Transaction**:
   1. Computes Bangkok `cutoff_at` (`now()` for current week; Sunday `23:59:59.999+07` for previous week) so mid-week publishes NEVER drop Friday-evening/weekend completed work — items finished after publish keep `captured_in_snapshot_id IS NULL` and flow automatically into the next week's delta.
   2. Freezes **FULL `leadership_visible` operational detail** into `weekly_snapshots.leadership_payload` JSONB (workstreams, milestones, completed & active tasks with pre-increment carry-over counts, open & resolved issues with frozen `age_days`, full routine runs + 12-week history strip, active cycles + entities storing **both `display_name` and `alias_code`**, and week deliverables with raw private storage paths) so BOTH Executive View, Operational View, and Print PDF replay identically forever.
   3. Freezes `team_internal` history into `snapshot_internal_notes.internal_payload` JSONB (separate RLS-locked table; zero `viewer` access).
   4. Marks snapshot `status = 'published'`, `published_by`, `published_at = now()`, and stamps `captured_in_snapshot_id = snapshot_id` on captured `done` tasks, `resolved` issues, and week deliverables.
   5. Increments `carry_over_count = carry_over_count + 1` (and stamps `last_carried_week_key = week_key` for idempotency) ONLY on `todo | in_progress | blocked` tasks (`created_at <= cutoff_at`) and `open | in_progress` issues (`opened_at <= cutoff_at`) across **`active` AND `maintenance`** workstreams — **never** on `backlog`, `done`, `resolved`, or `archived` workstreams.
4. **Historical Replay**: Selecting any past week in the **Week Selector** (`W48 ← W49 ← W50 → Live`) renders BOTH Executive View and Operational View directly from the frozen `leadership_payload` (with freshly server-signed 15-min URLs for archived screenshot paths and live Alias Mask toggling) alongside that week's meeting comments and Action Items.
5. **Post-Publish Editorial Amendments (Immutable History)**: Published snapshots **never revert to `'draft'`** and cannot be deleted; PostgreSQL triggers lock `status`, `leadership_payload`, `internal_payload` (including blocking `DELETE` on `snapshot_internal_notes` once published), and `published_at` permanently. Admin/Editor can click **"แก้ไขหมายเหตุหลังเผยแพร่ (Edit Published Notes)"** to amend ONLY `headline`, `featured_deliverable_ids` (the authoritative rendering source of truth for snapshot featured visuals across UI, Meeting Mode, and Print PDF; validated subset of captured deliverables), and `snapshot_internal_notes.notes`, or append `action_items`/`comments`, without altering frozen historical facts or re-triggering carry-over increments. *(Builder-Check Refinement)*
6. **Action Items Loop**: Comments flagged with `is_followup_flag = true` by Manager, Head of Procurement, or Team atomically create `action_items` linked via `source_comment_id`; open Action Items surface in the `"ติดตามจากสัปดาห์ก่อน"` banner every week until closed, at which point a DB trigger marks the originating comment `is_resolved = true`. **Non-Leakage Guard**: `is_followup_flag = true` is allowed **ONLY on `visibility = 'leadership_visible'` comments** (never `team_internal`), enforced by PostgreSQL `CHECK`, trigger validation on `source_comment_id`, and UI disabling/hiding the flag on internal comments.

### Module 6: Visual Deliverables, Client-Side Quick Redact & PDF Brief Export
- **Deliverable Types**: Single `screenshot`, `before_after` pair (interactive drag slider on screen; auto side-by-side in Print PDF), or `link` (external Power BI / SharePoint / OneDrive URL).
- **Quick Blur / Redact Uploader**:
  - Supports drag-and-drop, file picker, AND direct clipboard paste (`Ctrl+V` straight from Windows Snipping Tool).
  - Opens an HTML5 Canvas preview where the user drags rectangular **Blur** (irreversible pixelation) or **Solid Mask** boxes over sensitive numbers/names, undo/reset boxes, hold-to-preview before redaction, and apply.
  - Compresses client-side to WebP (max 1920px wide, quality ~0.82, ~150–300 KB per image — allowing 1 GB free Supabase Storage to hold ~3,500+ screenshots). *(Designer call)*
  - Uploads only the flattened redacted output to Supabase Private Storage bucket `deliverables` at object path `{workstream_id}/{uuid}.webp` (matching `deliverables.image_path`).
- **1-Click Export Weekly Brief (PDF)**:
  - Dedicated print route (`/weekly/[weekKey]/print?view=executive|operational&maskAliases=true|false`) styled with precision `@media print` CSS (landscape A4 executive deck layout, white print canvas, clean page breaks, crisp Thai/English vector text, redacted screenshots, health matrix, weekly diff, and action items).
  - **Hard Print Safety**: Always strips `team_internal` items & `snapshot_internal_notes` even when printed by `admin`/`editor`, and completely omits `display_name` from HTML when `maskAliases=true`. Invokes native browser Print / Save as PDF (`window.print()`) at $0 cost.

---

## 7. Visual Direction & Non-AI Design System

### Aesthetic Principles ("Executive Editorial Workspace")
- **Warm Neutral Light Mode**: Designed to feel like a bespoke operational brief / architectural studio tool (Linear / Stripe / Swiss editorial clarity) rather than a generic AI dashboard.
- **No AI Clichés**: Zero purple/cyan gradients, zero glassmorphism blur cards, zero emoji icons (use crisp 1.5px stroke **Lucide** icons only), zero decorative sparklines or vanity pie charts.
- **Projector Legibility**: High contrast ink, generous breathing room, crisp 1px structural borders, tabular figures (`tabular-nums`) for percentages, dates, and day counts.

### Design Tokens *(Designer Call — adjustable)*
- **Background Canvas**: `#F8F7F4` (Warm Alabaster)
- **Surface / Card**: `#FFFFFF` with `1px solid #E6E3DC` border
- **Subtle Surface / Table Header**: `#F2F0EB`
- **Primary Ink**: `#171717` | **Secondary Ink**: `#57534E` | **Muted**: `#8A847C`
- **Primary Accent**: `#1E3A5F` (Deep Forest Slate — buttons, active states, links)
- **Semantic Status Colors** *(strictly functional)*:
  - `on_track / done / matched`: `#15803D` text on `#ECFDF3` tint
  - `at_risk / in_progress / carry_over`: `#B45309` text on `#FEF9EE` tint
  - `blocked / critical / mismatch`: `#B91C1C` text on `#FEF2F2` tint
- **Typography**: `IBM Plex Sans Thai` + `IBM Plex Sans` for UI and Thai prose; `IBM Plex Mono` for week codes (`W51`), alias codes (`DIST-04`), timestamps, and numeric metrics.

### Structural Layout Sketches

#### A. Weekly Review — Executive & Meeting Mode
```text
+---------------------------------------------------------------------------------+
| [Cadence]  Weekly Review  |  [< W50 | W51 (14–20 ธ.ค.) ▼ | Live]                |
|            [Executive | Operational]   [Mask Aliases]  [Meeting Mode]  [PDF]    |
+---------------------------------------------------------------------------------+
| FOLLOW-UP FROM W50 (2 open)                                                     |
|  [ ] Head of Procurement: ยืนยันรอบส่ง Partner Meeting Q4      (Partnership)    |
+---------------------------------------------------------------------------------+
| WEEKLY HEADLINE (W51)                                                           |
|  "Procurement ขึ้น Vendor Dim Table เสร็จแล้ว; Partnership เคลียร์ Matched 8/12" |
+---------------------------------------------------------------------------------+
| WORKSTREAMS OVERVIEW (4)                                                        |
| +-------------------+ +-------------------+ +---------------+ +---------------+ |
| | Procurement   ●OK | | Partnership  ●RSK | | IT Asset  ●OK | | Sub-contract  | |
| | Star Schema  75%  | | Q4 Rebate   8/12  | | Archive  100% | | In Dev   40%  | |
| | Clean W51: ✓ Done | | Mismatch: 2 เจ้า  | | Maintenance   | | Blocker: 1    | |
| +-------------------+ +-------------------+ +---------------+ +---------------+ |
+---------------------------------------------------------------------------------+
| THIS WEEK'S VISUAL DELIVERABLES (Click to expand / Before-After)                |
| [ Screenshot: Vendor Dim Schema ] [ Before/After: PO Page ] [ + Open Power BI ] |
+---------------------------------------------------------------------------------+
| COMPLETED THIS WEEK (5)     | IN PROGRESS / CARRY-OVER (4) | BLOCKERS (2)       |
| ✓ แยก Vendor Dim Table      | • หน้า PO Summary (ค้าง 2W)  | ! รอ IT เปิดสิทธิ์ |
| ✓ คลีนชื่อ Vendor ไทย W51   | • ตรวจเงื่อนไข DIST-04       |   (ค้าง 6 วัน)     |
+-----------------------------+------------------------------+--------------------+
```

#### B. Workstream Detail — Partnership Cycle Matrix Tab
```text
+---------------------------------------------------------------------------------+
| <- Workstreams / Partnership Dashboard          [● At Risk]  [Open Dashboard ↗] |
| [Overview & Visuals]  [Milestones & Tasks]  [Blockers (2)]  [Cycle Matrix]      |
+---------------------------------------------------------------------------------+
| Cycle: [ Q4 2026 ▼ ]  [+ Start Next Quarter]       [Toggle: Real Name / Alias]  |
| Summary: 12 Distributors · Matched 8 · Mismatch 2 · รอตรวจ 2 · พร้อมส่ง Head 6   |
+---------------------------------------------------------------------------------+
| Distributor | Stage (1–7)               | Recon Check | Last Checked | Note     |
|-------------+---------------------------+-------------+--------------+----------|
| DIST-01     | [6. ส่ง Head of Proc. ▼]  | ● Matched   | 19 ธ.ค. (BA) | ครบถ้วน  |
| DIST-02     | [3. กำลังคำนวณ/ตรวจ   ▼]  | ● Mismatch  | 20 ธ.ค. (คุณ)| รอ PO ปลาย|
| DIST-03     | [1. รอไฟล์ Excel      ▼]  | ○ รอตรวจ    | —            | ตามแล้ว  |
+---------------------------------------------------------------------------------+
```

---

## 8. Data Model & Security Architecture (Supabase)

### Core PostgreSQL Tables *(Full DDL, Triggers & RPCs in `2026-12-21-db-rls-security-blueprint.md`)*
1. `profiles` — `id (FK auth.users)`, `email`, `full_name`, `role ('admin'|'editor'|'viewer')`, `viewer_tier ('manager'|'head_of_procurement'|null)`, `default_view ('operational'|'executive')`, `is_active (bool)`, `created_at`, `updated_at`.
2. `workspace_settings` — singleton row (`id = 1`): `workspace_name`, `weekly_meeting_day (0-6)`, `default_mask_aliases (bool)`, `viewer_default_landing ('latest_published' — locked CHECK)`, `updated_by`, `updated_at`.
3. `workstreams` — `id`, `slug (unique)`, `name`, `description`, `status ('active'|'maintenance'|'archived')`, `health ('on_track'|'at_risk'|'blocked')`, `current_phase`, `progress_percent (0-100)`, `owner_id`, `enabled_modules (jsonb: {milestones, issues, weekly_routine, cycle_matrix})`, `primary_link`, `sort_order`, `created_at`, `updated_at`.
4. `milestones` — `id`, `workstream_id`, `title`, `description`, `target_date`, `progress_percent`, `manual_progress (bool)`, `status ('planned'|'in_progress'|'completed')`, `sort_order`, `visibility`, `created_at`, `updated_at`.
5. `tasks` — `id`, `workstream_id`, `milestone_id`, `title`, `description`, `status ('backlog'|'todo'|'in_progress'|'blocked'|'done')`, `owner_id`, `due_date`, `completed_at`, `carry_over_count`, `last_carried_week_key`, `captured_in_snapshot_id`, `visibility`, `created_at`, `updated_at`.
6. `issues` — `id`, `workstream_id`, `title`, `description`, `category`, `severity`, `waiting_on`, `status ('open'|'in_progress'|'resolved')`, `owner_id`, `opened_at`, `resolved_at`, `resolution_note`, `carry_over_count`, `last_carried_week_key`, `captured_in_snapshot_id`, `visibility`, `created_at`, `updated_at`.
7. `deliverables` — `id`, `workstream_id`, `title`, `caption`, `deliverable_type ('screenshot'|'before_after'|'link')`, `image_path`, `before_image_path`, `external_url`, `week_key`, `is_featured`, `captured_in_snapshot_id`, `visibility`, `created_by`, `created_at`, `updated_at`.
8. `routine_templates` — `id`, `workstream_id`, `name`, `steps (jsonb)`, `is_active`, `created_at`, `updated_at`.
9. `routine_runs` — `id`, `template_id`, `workstream_id`, `week_key`, `status`, `step_states (jsonb)`, `notes`, `performed_by`, `completed_at`, `visibility`, `created_at`, `updated_at`, `UNIQUE(template_id, week_key)`.
10. `cycle_definitions` — `id`, `workstream_id`, `name`, `stages (jsonb)`, `is_active`, `sort_order`, `created_at`, `updated_at`.
11. `cycle_entities` — `id`, `cycle_id`, `workstream_id`, `display_name`, `alias_code`, `current_stage_id`, `reconciliation_status ('not_checked'|'matched'|'mismatch')`, `last_checked_at`, `checked_by`, `variance_note`, `owner_id`, `due_date`, `external_link`, `visibility`, `sort_order`, `created_at`, `updated_at` *(ZERO financial/baht columns)*.
12. `weekly_snapshots` — `id`, `week_key (unique)`, `week_start`, `week_end`, `cutoff_at`, `status ('draft'|'published')`, `headline`, `featured_deliverable_ids (uuid[])`, `leadership_payload (jsonb)`, `created_by`, `published_by`, `published_at`, `created_at`, `updated_at`.
13. `snapshot_internal_notes` *(separate table for airtight RLS)* — `snapshot_id (PK, FK weekly_snapshots)`, `notes (text)`, `internal_payload (jsonb)`, `updated_by`, `updated_at`.
14. `action_items` — `id`, `snapshot_id (nullable)`, `workstream_id (nullable)`, `source_comment_id (nullable FK comments)`, `title`, `raised_by_label`, `owner_id`, `due_week`, `status ('open'|'done')`, `created_by`, `created_at`, `resolved_at`, `updated_at`.
15. `comments` — `id`, `target_type ('snapshot'|'workstream'|'task'|'issue'|'deliverable')`, `target_id`, `author_id`, `body`, `is_followup_flag`, `is_resolved`, `visibility`, `created_at`, `updated_at`.

### Row-Level Security (RLS), Atomic RPCs & Auth Enforcement
- RLS **enabled on all 15 tables** (default deny; `anon` has zero access everywhere).
- Security helpers (`SECURITY DEFINER`, `search_path = public, pg_temp`):
  - `public.current_user_role()` — returns `profiles.role` ONLY when `is_active = true` (instant DB revocation upon deactivation).
  - `public.get_team_roster()` — exposes non-sensitive display names/roles/tiers for UI pickers without leaking colleague emails to `viewer`.
  - `public.can_viewer_access_target(target_type, target_id)` — enforces polymorphic comment target visibility for `viewer`.
- Atomic PL/pgSQL RPCs (`admin`/`editor` only): `prepare_weekly_draft(p_week_key)`, `publish_weekly_snapshot(p_snapshot_id)`, `clone_cycle(p_source_cycle_id, p_new_name, p_deactivate_source)`.
- **Read Policies**:
  - `admin` / `editor`: full read across all tables.
  - `viewer`:
    - `workstreams`, `workspace_settings`, `routine_templates`, `cycle_definitions`: readable; `profiles`: own row only (`get_team_roster()` for display names).
    - `milestones`, `tasks`, `issues`, `deliverables`, `routine_runs`, `cycle_entities`: strictly `visibility = 'leadership_visible'`.
    - `comments`: strictly `visibility = 'leadership_visible' AND can_viewer_access_target(target_type, target_id)`.
    - `weekly_snapshots`: strictly `status = 'published'`.
    - `snapshot_internal_notes`: **zero access** (`admin` / `editor` only).
    - `action_items`: readable when `snapshot_id IS NULL` or linked to a `published` snapshot.
- **Write Policies**:
  - `admin` / `editor`: create/update operational tables & snapshots (immutability triggers lock published payloads); only `admin` can archive/delete workstreams, update `workspace_settings`, deactivate/manage `profiles` roles, or purge unredacted storage objects.
  - `viewer`: can `INSERT`/`UPDATE`/`DELETE` own `leadership_visible` comments on accessible targets and `INSERT` open `action_items` linked to published snapshots (never `UPDATE`/`DELETE` action items).
- **Storage & Signed URLs**:
  - Private bucket `deliverables` (`public = false`, max 5 MB, `image/webp` and `image/png` only — SVG blocked), object paths `{workstream_id}/{uuid}.webp` (or `.png`).
  - Only `admin` / `editor` can upload/select directly (**zero direct `viewer` Storage `SELECT`**); on `DELETE`, `admin` can purge any object (Emergency Unredacted Purge), while `editor` can delete ONLY objects uncaptured and unreferenced by any published snapshot.
  - Server Components & `POST /api/deliverables/signed-urls` perform an RLS-scoped check with the caller's JWT before minting 15-minute Signed URLs (`Cache-Control: private, no-store`).
- **Invite-Only Onboarding (Option A — Zero-SMTP Locked)**:
  - Supabase Auth `Allow new users to sign up` = **OFF**.
  - Initial `admin` bootstrapped once via Supabase Dashboard / bootstrap script + seed SQL.
  - Subsequent invites & password resets executed from `/settings` via protected Route Handler `/api/admin/users/*` verifying active `admin`, calling `supabaseAdmin.auth.admin.generateLink({ type: 'invite' | 'recovery', email })`, upserting `profiles`, and returning an **anti-prefetch safe** app URL (`/auth/accept-invite?token_hash=...`) for Admin to copy & send via Teams/LINE. Daily sign-in uses Email + Password + optional TOTP 2FA (no custom SMTP, no Magic Link / Email OTP).

---

## 9. Decision Ownership Summary

### Decisions Confirmed by User
- Replace weekly slides with a full historical week-by-week tracking web app (Q1, Q6).
- Include all 4 visual views: Executive Overview, Visual Deliverables Gallery + links, Weekly Diff & History, and Operational Cadence Trackers (Q1).
- Two leadership viewer tiers (**Manager** and **Head of Procurement**) alongside Team Editors (**Owner + BA**), with both Read-only Login + Meeting Mode (Q2, Q7).
- `Team Internal` vs `Leadership Visible` visibility split + `Executive View` / `Operational View` switcher (Q7).
- Dynamic & modular workstreams seeded with the 4 real dashboards + Display Alias/Code privacy toggle (Q4, Q8).
- Private Storage Signed URLs + client-side Quick Blur/Redact before upload + 1-click PDF Weekly Brief export (Q9).
- **Zero financial/baht numbers stored in the web app** — Partnership tracks 7 stages + `Matched / Mismatch` status + qualitative notes; exact baht reconciliation stays in owner's Excel (Q11).
- Personal Private Cloud, $0/month Free Tier, zero impact on company IT, Approach 1 selected: **Next.js + Supabase + Vercel** (strictly 2 cloud accounts; Node.js + GitHub available) (Q3, Q10, Q12, Approach Selection).
- Warm Neutral Light Mode Editorial/Executive aesthetic (Q5), Thai + English hybrid UI, Mon–Sun weekly cycle (`Asia/Bangkok`) with configurable meeting day (Q13).
- **Auth & Invite = Option A (Locked)**: Invite-only **Email + Password (+ optional TOTP 2FA) ONLY** — zero custom SMTP, NO Magic Link / Email OTP. Admin generates one-time anti-prefetch setup/reset links in `/settings` and copies them manually via Teams/LINE. *(Option B Custom SMTP + Email OTP rejected.)*
- **Viewer Mid-Week Landing = Option A (Locked)**: `viewer` users (Manager / Head of Procurement) opening `/weekly` default to the **Latest Published Snapshot**, with a prominent 1-click **`Live (สัปดาห์ปัจจุบัน)`** tab showing strictly `leadership_visible` live progress (cold-start fallback to `Live` only when zero snapshots are published). *(Option B Live-default for Viewers rejected.)*

### Settled Designer Calls & Builder-Check Refinements
1. **Working Title**: Named *Cadence* (easily renamed in Workspace Settings).
2. **Delete/Archive Boundary**: `editor` (BA) can manage all day-to-day items and publish weekly snapshots, while archiving/deleting whole workstreams, emergency unredacted storage purges, and managing user invites/roles are `admin`-only.
3. **Airtight Internal Isolation**: `snapshot_internal_notes` is separated into its own RLS-locked table (zero `viewer` access) storing BOTH editable `notes` text AND frozen `internal_payload` JSONB (`team_internal` history).
4. **Full Historical Operational Replay**: `weekly_snapshots.leadership_payload` freezes complete `leadership_visible` operational detail — including full routine `step_states` + 12-week history strip and Partnership cycle entities with **both `display_name` and `alias_code`** — so Executive View, Operational View, Alias Masking, and Print PDF replay identically forever.
5. **Delta-Based Weekly Capture (Zero Dropped Weekend Tasks)**: `captured_in_snapshot_id` + Bangkok `cutoff_at` (`now()` for current week, Sunday `23:59:59.999+07` for previous unpublished week) guarantee mid-week publishes never drop tasks finished Friday evening–Sunday.
6. **`backlog` vs. Weekly Committed Carry-Over Scope**: Task status separates `backlog` (future roadmap) from `todo | in_progress | blocked | done`. Carry-over increments ONLY on `todo | in_progress | blocked` tasks and `open | in_progress` issues (`created_at/opened_at <= cutoff_at`) across `active` & `maintenance` workstreams — never `backlog`, `done`, `resolved`, or `archived` workstreams — guarded by `last_carried_week_key`.
7. **Immutable Published History with Editorial-Only Edits**: Published snapshots never revert to `'draft'` and lock `leadership_payload` & `internal_payload` via PostgreSQL triggers; Admin/Editor may amend only `headline`, `featured_deliverable_ids`, `snapshot_internal_notes.notes`, and append `action_items`/`comments` without re-triggering carry-over.
8. **Meeting Mode Safe Draft Preview**: Meeting Mode hard-unmounts all `team_internal` items and `snapshot_internal_notes` even when an `admin` or `editor` previews a `draft` snapshot (and Print PDF always strips `team_internal` & omits real names when `maskAliases=true`).
9. **Client-Side WebP Compression**: Compress redacted screenshots client-side (max 1920px WebP, ~150–300 KB) so 1 GB free Supabase storage comfortably holds 3,500+ crisp screenshots; SVG uploads forbidden; zero direct `viewer` Storage `SELECT`.
10. **Clone Next Quarter (`clone_cycle`)**: 1-click atomic Partnership cycle clone preserving distributor entities & aliases while resetting Stage 1, `not_checked`, `variance_note = NULL`, and `external_link = NULL`.
11. **Print-to-PDF Brief**: Dedicated `@media print` A4 Landscape route (`window.print()`) instead of a paid headless-Chrome service ($0/mo cost, sharp Thai vector text).
12. **Typography & Palette**: `IBM Plex Sans Thai` + `IBM Plex Sans` + `IBM Plex Mono` on Warm Alabaster (`#F8F7F4`) + Deep Forest Slate (`#1E3A5F`) + strict botanical/ochre/brick semantic tones, zero emojis, zero AI clichés.

### Detailed Implementation Blueprints (Ready for Phase 2 Upon Approval)
- **Schema, RLS, RPCs, Auth Option A & Security Headers**: [2026-12-21-db-rls-security-blueprint.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md)
- **Design Tokens, Components, Screen Wireframes, Quick Redact Canvas & Print PDF**: [2026-12-21-editorial-design-system.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-editorial-design-system.md)
- **Operational State Machines, Seed Data, Thai+English Microcopy & Phase 2 Parallel Build Plan**: [2026-12-21-workflows-and-seed-spec.md](file:///d:/OneDrive%20-%20Benchachinda%20Group/follow%20up%20by%20week%20task/docs/superpowers/specs/2026-12-21-workflows-and-seed-spec.md)

### Left to the Builder
- Exact Next.js App Router component internals, Server Action wiring, and Tailwind v4 utility composition following the locked blueprints above.
- Zod validation schemas, generated Supabase TypeScript types (`supabase gen types`), and Next.js SSR middleware implementation details.
- HTML5 Canvas pointer/keyboard implementation for the Quick Blur/Redact studio following the blueprint contract.
- SQL migration file numbering and automated verification test suite execution (`T-01`..`T-17` RLS/RPC/Auth checks + UI/PDF checks).
