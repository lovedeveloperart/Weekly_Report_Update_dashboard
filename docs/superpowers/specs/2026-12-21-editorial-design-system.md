# Editorial Design System & UI/UX Blueprint: Cadence

- **Companion Specs**:
  - Master Draft Spec: `2026-12-21-weekly-work-tracker-design.md`
  - DB / RLS / Security Blueprint: `2026-12-21-db-rls-security-blueprint.md`
  - Workflows & Seed Spec: `2026-12-21-workflows-and-seed-spec.md`
- **Date**: 2026-12-21
- **Status**: Finalized Blueprint (Locked: Auth Option A + Viewer Latest-Published Default) — Ready for QA Audit
- **Target UI Stack**: Next.js (App Router, TypeScript) + Tailwind CSS (v4 `@theme` CSS-first tokens) + Lucide React (`1.5px` stroke) + HTML5 Canvas (client-side redaction)
- **Aesthetic Direction**: **Executive Editorial Workspace** — Warm Neutral Light Mode inspired by Swiss editorial layouts, Linear, and Stripe; engineered for Thai + English legibility across desk monitors and conference-room TVs/projectors.

---

## 1. Design Philosophy & Anti-AI Visual Craft Charter

The single strongest visual mandate is **"design ที่สวยๆ ไม่เอไอ"** — an executive operational brief crafted with architectural restraint, never resembling a generic AI-generated SaaS template.

### Hard Visual Craft Rules (Enforceable During Code Review)

| Dimension | Required Craft Standard | Strictly Prohibited (Anti-AI) |
|---|---|---|
| **Color & Planes** | Warm Alabaster canvas (`#F8F7F4`), crisp Paper White surfaces (`#FFFFFF`), subtle stone chrome (`#F2F0EB`), Deep Forest Slate primary accent (`#1E3A5F`). | Purple, indigo, cyan, or neon accent palettes; dark-mode-first glowing cards; multi-stop CSS linear/radial gradients on cards, headers, or buttons. |
| **Depth & Borders** | Structural `1px solid #E6E3DC` border grammar. Flat surfaces at rest; subtle warm neutral shadows reserved strictly for floating popovers, modals, and the Meeting Mode dock. | Glassmorphism (`backdrop-filter: blur()` on cards, rails, or navbars), heavy drop shadows (`shadow-xl` on cards), hover lift gimmicks (`hover:-translate-y-1`). |
| **Iconography** | **Lucide React** monochrome icons with fixed `strokeWidth={1.5}` in `#57534E` / `#171717` / `#1E3A5F` (or functional semantic ink). | **Zero emoji** (`🚀`, `🔥`, `✅`, `📊`, `⚠️`) anywhere in navigation, section headings, status badges, buttons, empty states, or Print PDF headers. |
| **Data Visualization** | Typographic KPIs (`tabular-nums`), hairline segmented progress/stage bars (`4px–6px`), and the discrete 12-week routine consistency matrix. | Decorative sparklines, vanity donut/pie charts, radar charts, animated progress stripes, or fake trend arrows without underlying time-series semantics. |
| **Typography** | `IBM Plex Sans` + `IBM Plex Sans Thai` + `IBM Plex Mono`. Generous Thai vertical line-height (`1.35–1.65`) so upper vowels and tone marks never clip. | Tight Western `leading-none` / `leading-tight` on Thai copy; `tracking-widest` on Thai glyphs (breaks vowel attachment); oversized hero banners pushing real work below the fold. |
| **Confidentiality UX** | Unmistakable visual boundaries for `team_internal` notes (only for `admin`/`editor` outside Meeting Mode), 1-click Alias Masking, and **zero financial/baht columns**. | Rendering `team_internal` data in Meeting Mode (even via CSS hide), exposing real distributor names when masked, or displaying any `฿` / monetary amount columns. |

> **Exception to `backdrop-filter`**: Blur is permitted **only** as (1) the irreversible pixelation/box-blur brush inside the Client-Side Redaction Canvas (`Section 5.4`), and (2) an understated static scrim (`rgba(23, 23, 23, 0.45)`, no blur required) behind modal dialogs and the image lightbox.

---

## 2. Complete Design Token System

### 2.1 CSS Custom Properties & Tailwind v4 `@theme` Mapping

Place in `src/app/globals.css`. Every token maps 1:1 to Tailwind utility classes (`bg-canvas`, `bg-surface`, `text-ink-primary`, `border-default`, `bg-accent`, `text-status-ok`, etc.).

```css
@import "tailwindcss";

:root {
  /* === Surfaces (Warm Alabaster Paper Architecture) === */
  --bg-canvas: #F8F7F4;          /* Page background */
  --bg-surface: #FFFFFF;         /* Cards, tables, modals, primary panels */
  --bg-subtle: #F2F0EB;          /* Table headers, inset cards, skeleton fill, nav rail bg */
  --bg-inset: #EAE6DE;           /* Segmented control well, keycaps, progress track */
  --bg-row-hover: #FAF9F6;       /* Subtle warm table/list hover */

  /* === Structural 1px Borders === */
  --border-subtle: #EDEAE4;      /* Internal row dividers, card hairlines */
  --border-default: #E6E3DC;     /* Primary card, table, input, and shell boundaries */
  --border-strong: #CFCAC0;      /* Hover border, secondary controls, dashed dropzones */
  --border-focus: #1E3A5F;       /* Focus-visible outline */

  /* === Ink Hierarchy (Contrast-Verified on #FFFFFF and #F8F7F4) === */
  --ink-primary: #171717;        /* ~15.8:1 on canvas — headings, primary data, titles */
  --ink-secondary: #57534E;      /* ~7.0:1 on canvas (AAA) — body metadata, table headers */
  --ink-tertiary: #6B655E;       /* ~5.3:1 on canvas (AA) — timestamps, secondary captions */
  --ink-muted: #8A847C;          /* Non-text cues, inactive icons, placeholders ONLY */
  --ink-inverse: #FFFFFF;        /* Ink on --accent-primary surfaces */

  /* === Primary Accent (Deep Forest Slate) === */
  --accent-primary: #1E3A5F;     /* Primary buttons, active nav/tabs, links, selected week */
  --accent-primary-hover: #162C49;
  --accent-primary-active: #102138;
  --accent-tint: #EEF2F6;        /* Active rail item, selected chip, action-item header */
  --accent-border: #C5D1DF;      /* Accent hairline border */

  /* === Semantic Status Tokens (Strictly Functional) === */
  /* Positive / Botanical: on_track, done, matched, completed, published */
  --status-ok-ink: #15803D;      /* ~5.1:1 on ok-bg */
  --status-ok-bg: #ECFDF3;
  --status-ok-border: #BBF7D0;
  --status-ok-dot: #16A34A;

  /* Warning / Ochre: at_risk, in_progress, carry_over (2W), completed_with_issues, draft, high */
  --status-warn-ink: #B45309;    /* ~5.0:1 on warn-bg */
  --status-warn-bg: #FEF9EE;
  --status-warn-border: #FDE68A;
  --status-warn-dot: #D97706;

  /* Critical / Brick: blocked, critical, mismatch, carry_over (3W+), blocker_age (7d+) */
  --status-crit-ink: #B91C1C;    /* ~5.9:1 on crit-bg */
  --status-crit-bg: #FEF2F2;
  --status-crit-border: #FECACA;
  --status-crit-dot: #DC2626;

  /* Neutral / Stone: backlog, todo, planned, not_checked, pending, skipped, maintenance, archived */
  --status-neutral-ink: #57534E;
  --status-neutral-bg: #F2F0EB;
  --status-neutral-border: #E6E3DC;
  --status-neutral-dot: #8A847C;

  /* Visibility — Team Internal (Admin/Editor ONLY, unmounted in Meeting Mode) */
  --internal-ink: #475569;       /* Cool Slate — distinct from warm stone, zero purple */
  --internal-bg: #F1F5F9;
  --internal-border: #CBD5E1;
  --internal-stripe: #64748B;

  /* === Elevation (Restrained Warm Neutral Shadows) === */
  --shadow-none: none;
  --shadow-popover: 0 4px 12px -2px rgba(23, 23, 23, 0.08), 0 0 0 1px rgba(23, 23, 23, 0.04);
  --shadow-modal: 0 16px 40px -8px rgba(23, 23, 23, 0.16), 0 0 0 1px rgba(23, 23, 23, 0.06);
  --shadow-dock: 0 8px 24px -4px rgba(23, 23, 23, 0.14), 0 0 0 1px rgba(23, 23, 23, 0.08);

  /* === Radius Scale (Architectural Precision) === */
  --radius-xs: 4px;              /* Badges, status pills, 12-week cells, keycaps */
  --radius-sm: 6px;              /* Buttons, inputs, dropdown triggers, segmented pills */
  --radius-md: 8px;              /* Cards, data tables, alert banners */
  --radius-lg: 10px;             /* Modals, redact studio, image lightbox */
  --radius-full: 9999px;         /* Status dots (6px–8px) and user avatars ONLY */

  /* === Layout & Motion === */
  --rail-width: 236px;
  --rail-collapsed: 64px;
  --topbar-height: 56px;
  --content-max: 1280px;
  --content-max-meeting: 1440px;
  --ease-editorial: cubic-bezier(0.2, 0, 0, 1);
  --dur-fast: 120ms;
  --dur-base: 180ms;
}

/* Meeting Mode Projector Overrides (applied on <html> or shell root) */
.meeting-mode {
  --ink-secondary: #44403C;      /* Deeper stone for washed-out conference projectors */
  --ink-tertiary: #57534E;
  --border-default: #D6D1C7;     /* Crisper hairline contrast on 1080p TVs */
}

@theme inline {
  --color-canvas: var(--bg-canvas);
  --color-surface: var(--bg-surface);
  --color-subtle: var(--bg-subtle);
  --color-inset: var(--bg-inset);
  --color-row-hover: var(--bg-row-hover);

  --color-border-subtle: var(--border-subtle);
  --color-border-default: var(--border-default);
  --color-border-strong: var(--border-strong);

  --color-ink-primary: var(--ink-primary);
  --color-ink-secondary: var(--ink-secondary);
  --color-ink-tertiary: var(--ink-tertiary);
  --color-ink-muted: var(--ink-muted);

  --color-accent: var(--accent-primary);
  --color-accent-hover: var(--accent-primary-hover);
  --color-accent-tint: var(--accent-tint);
  --color-accent-border: var(--accent-border);

  --color-ok-ink: var(--status-ok-ink);
  --color-ok-bg: var(--status-ok-bg);
  --color-ok-border: var(--status-ok-border);
  --color-warn-ink: var(--status-warn-ink);
  --color-warn-bg: var(--status-warn-bg);
  --color-warn-border: var(--status-warn-border);
  --color-crit-ink: var(--status-crit-ink);
  --color-crit-bg: var(--status-crit-bg);
  --color-crit-border: var(--status-crit-border);
  --color-neutral-ink: var(--status-neutral-ink);
  --color-neutral-bg: var(--status-neutral-bg);
  --color-neutral-border: var(--status-neutral-border);
  --color-internal-ink: var(--internal-ink);
  --color-internal-bg: var(--internal-bg);
  --color-internal-border: var(--internal-border);

  --font-sans: var(--font-ibm-plex-sans), var(--font-ibm-plex-sans-thai), -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: var(--font-ibm-plex-mono), ui-monospace, SFMono-Regular, monospace;
}
```

> **Contrast Guardrail on `#8A847C`**: `#8A847C` measures ~3.47:1 on `#F8F7F4` (below WCAG AA 4.5:1 for small text). Therefore, `--ink-muted (#8A847C)` is restricted strictly to **icons, structural slashes, placeholder hints, and inactive dividers**, while all readable timestamps and captions MUST use `--ink-tertiary (#6B655E, 5.3:1)` or `--ink-secondary (#57534E, 7.0:1)`.

### 2.2 Typography Scale & Thai Diacritic Breathing-Room Rules

Load fonts via `next/font/google` in `src/app/layout.tsx`:
- `IBM_Plex_Sans` — weights `['400', '500', '600']`, subsets `['latin']`, `variable: '--font-ibm-plex-sans'`, `display: 'swap'`
- `IBM_Plex_Sans_Thai` — weights `['400', '500', '600']`, subsets `['thai', 'latin']`, `variable: '--font-ibm-plex-sans-thai'`, `display: 'swap'`
- `IBM_Plex_Mono` — weights `['400', '500', '600']`, subsets `['latin']`, `variable: '--font-ibm-plex-mono'`, `display: 'swap'`

#### Mandatory Thai Typography Rules
1. **Tone-Mark Clearance**: Thai stacks 4 vertical tiers (lower vowel `ุ ู`, consonant, upper vowel `ิ ี ึ ื ั`, tone mark `่ ้ ๊ ๋`). **Never** use `leading-none` (`1.0`) or `leading-tight` (`1.25`) on any element that can contain Thai text. Minimums: Headings `1.35`, UI controls/pills/table cells `1.45`, body prose & variance notes `1.65`.
2. **Truncation Safety**: Any single-line Thai label using `truncate` (`overflow: hidden; text-overflow: ellipsis`) MUST include `leading-[1.45] py-[2px]` so high diacritics (e.g., `ผู้จัดจำหน่าย`, `สัปดาห์นี้`) are never sliced horizontally.
3. **Zero Tracking on Thai**: Never apply positive `letter-spacing` (`tracking-wide`, `tracking-wider`) to Thai strings — doing so detaches vowels and tone marks from base consonants. Reserve `uppercase tracking-[0.06em]` strictly for **English-only eyebrow headers** (e.g., `WEEKLY HEADLINE`, `WORKSTREAMS`, `FOLLOW-UP`).
4. **Tabular Figures Everywhere**: Apply `font-variant-numeric: tabular-nums` (`tabular-nums`) to every percentage (`75%`), week code (`2026-W51`), ratio (`8/12`), carry-over badge (`ค้าง 2W`), blocker age (`ค้าง 6 วัน`), and date (`19 ธ.ค.`).
5. **Line Measure**: Cap prose paragraphs (Weekly Headline, descriptions, notes) at `max-w-[68ch]` (`~760px`) even on 1440px projector screens.

#### Type Scale (Desk Mode vs. Meeting Mode vs. Print PDF)

| Token / Role | Font | Desk Size / LH | Meeting Mode Size / LH | Print PDF (`pt`) | Weight | Usage |
|---|---|---|---|---|---|---|
| `page-title` | Sans | `22px / 1.35` | `28px / 1.35` | `15pt / 1.35` | `600` | Page title (`Weekly Review`, Workstream name) |
| `headline-editorial` | Sans | `18px / 1.50` | `23px / 1.45` | `13pt / 1.45` | `500` | Weekly Headline executive pull-statement |
| `section-title` | Sans | `15px / 1.40` | `18px / 1.40` | `10.5pt / 1.40` | `600` | Card/section headings (`ทำเสร็จแล้ว`, `Blockers`) |
| `eyebrow-en` | Mono / Sans | `11px / 1.35` | `12px / 1.35` | `7.5pt / 1.30` | `600` | English-only uppercase eyebrows (`tracking-[0.06em]`) |
| `body-default` | Sans | `14px / 1.60` | `16.5px / 1.55` | `9.5pt / 1.50` | `400` | Task titles, descriptions, notes, comments |
| `body-compact` | Sans | `13px / 1.48` | `15px / 1.48` | `8.5pt / 1.45` | `400/500` | Table cells, dropdown options, checklist items |
| `caption-meta` | Sans | `12px / 1.45` | `13.5px / 1.45` | `8pt / 1.40` | `400/500` | Subtitles, owner names, waiting-on labels |
| `metric-kpi` | Mono | `20px / 1.20` | `26px / 1.20` | `14pt / 1.20` | `600` | Workstream `%`, Matched ratio (`8/12`), counts (`tabular-nums`) |
| `mono-code` | Mono | `12px / 1.40` | `14px / 1.40` | `8pt / 1.35` | `500` | `2026-W51`, `DIST-01`, `ค้าง 2W`, `ค้าง 6 วัน` |

### 2.3 Spacing & Structural Rhythm

- **Base Unit**: `4px` (`4, 8, 12, 16, 20, 24, 32, 40px`).
- **Page Gutter**: `24px` vertical between major editorial sections (`32px` in Meeting Mode); `24px–32px` horizontal viewport padding.
- **Card Padding**: `16px 20px` (Desk), `22px 26px` (Meeting Mode); card header separated by `1px solid #EDEAE4` with `12px 20px` padding.
- **Interactive Control Heights**: `36px` standard buttons/inputs, `32px` compact table-toolbar actions, `28px` filter pills, `40px` primary Meeting Mode touch/click dock buttons.

---

## 3. Component Grammar & Visual Standards

### 3.1 Iconography Rules (Lucide React — `strokeWidth={1.5}`)

All icons use `lucide-react` with global `strokeWidth={1.5}` and `aria-hidden="true"` when paired with a visible label. Never mix icon sets and never substitute emoji.

| UI Concept | Lucide Icon | Default Size | Color Token |
|---|---|---|---|
| Weekly Review / Week Picker | `CalendarRange` | `16px` | `--ink-secondary` / `--accent-primary` |
| Workstreams | `Layers` | `16px` | `--ink-secondary` |
| Deliverables Gallery | `Images` | `16px` | `--ink-secondary` |
| Blockers / Escalations | `AlertTriangle` | `14px` / `16px` | `--status-crit-ink` / `--ink-secondary` |
| Settings & Team | `Settings` | `16px` | `--ink-secondary` |
| Meeting Mode | `Presentation` | `16px` | `--accent-primary` |
| Mask Aliases (Active / Off) | `EyeOff` / `Eye` | `15px` | `--accent-primary` / `--ink-secondary` |
| Export PDF | `FileDown` | `15px` | `--ink-secondary` |
| Team Internal Visibility | `Lock` | `12px` | `--internal-ink` |
| External Link (Power BI / Excel) | `ArrowUpRight` | `14px` | `--accent-primary` |
| Quick Blur / Solid Redact | `Grid2x2` / `Square` | `15px` | `--ink-primary` |
| Clone Next Quarter | `CopyPlus` | `15px` | `--accent-primary` |
| Weekly Routine Checklist | `ListChecks` | `16px` | `--ink-secondary` |
| Cycle Matrix | `Table2` | `16px` | `--ink-secondary` |
| Carry-over Indicator | `CornerDownRight` | `12px` | semantic carry-over ink |
| Follow-up Flag / Action Item | `Flag` | `13px` | `--accent-primary` |

### 3.2 Editorial Cards & Panels

- Background `#FFFFFF`, border `1px solid #E6E3DC`, radius `8px`, `box-shadow: none`.
- Clickable cards (e.g., Workstream Health Card, Deliverable Thumbnail Card) respond on hover with `border-color: #CFCAC0` and subtle title underline or `#FAF9F6` tint (`120ms ease`) — **never** scale, bounce, or elevate vertically.
- `team_internal` cards/rows (shown ONLY to `admin`/`editor` outside Meeting Mode) carry a `2px solid #64748B` dashed left border, `#F1F5F9` subtle tint, and an explicit `[Lock] Internal` badge at top-right so editors never mistake private notes for leadership content.

### 3.3 Canonical Status Pill & Badge Grammar

Anatomy: `inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-[3px] text-[12px] font-medium leading-[1.45] whitespace-nowrap`. Every status pairs a `6px` circle dot (or `12px` icon) with text so color is never the sole indicator.

| Domain & Enum | Display Label (TH / EN Hybrid) | Ink | Fill | Border | Dot / Icon |
|---|---|---|---|---|---|
| **Workstream Health** | | | | | |
| `on_track` | `ปกติ · On Track` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `#16A34A` dot |
| `at_risk` | `เฝ้าระวัง · At Risk` | `#B45309` | `#FEF9EE` | `#FDE68A` | `#D97706` dot |
| `blocked` | `ติดขัด · Blocked` | `#B91C1C` | `#FEF2F2` | `#FECACA` | `#DC2626` dot |
| **Workstream Status** | | | | | |
| `active` | `Active` | `#1E3A5F` | `#EEF2F6` | `#C5D1DF` | none |
| `maintenance` | `Maintenance` | `#57534E` | `#F2F0EB` | `#E6E3DC` | none |
| `archived` | `Archived` | `#6B655E` | `#F8F7F4` | `#E6E3DC` | `Archive` 12px |
| **Milestone Status** | | | | | |
| `planned` | `วางแผนไว้` | `#6B655E` | `#F8F7F4` | `#E6E3DC` | hollow `#8A847C` dot |
| `in_progress` | `กำลังทำ` | `#B45309` | `#FEF9EE` | `#FDE68A` | `#D97706` dot |
| `completed` | `เสร็จแล้ว` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `Check` 12px |
| **Task Status** | | | | | |
| `backlog` | `Backlog` | `#6B655E` | `#F8F7F4` | `#E6E3DC` | dashed hollow dot |
| `todo` | `รอดำเนินการ` | `#57534E` | `#F2F0EB` | `#E6E3DC` | hollow `#8A847C` dot |
| `in_progress` | `กำลังทำ` | `#B45309` | `#FEF9EE` | `#FDE68A` | `#D97706` dot |
| `blocked` | `ติดปัญหา` | `#B91C1C` | `#FEF2F2` | `#FECACA` | `#DC2626` dot |
| `done` | `เสร็จแล้ว` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `Check` 12px |
| **Issue Status & Severity** | | | | | |
| `open` / `in_progress` / `resolved` | `เปิดอยู่` / `กำลังแก้` / `แก้ไขแล้ว` | Brick / Ochre / Botanical | matching tint | matching border | dot / `Check` |
| `low` / `medium` / `high` / `critical` | `Low` / `Medium` / `High` / `Critical` | `#57534E` / `#1E3A5F` / `#B45309` / `#B91C1C` | neutral / accent-tint / warn / crit | matching | `6px` square (`Critical` filled) |
| **Reconciliation (Partnership — Non-Financial)** | | | | | |
| `not_checked` | `รอตรวจ` | `#57534E` | `#F2F0EB` | `#E6E3DC` | hollow `#8A847C` dot |
| `matched` | `Matched` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `#16A34A` dot |
| `mismatch` | `Mismatch` | `#B91C1C` | `#FEF2F2` | `#FECACA` | `#DC2626` dot |
| **Routine Run Status** | | | | | |
| `pending` | `ยังไม่ทำ` | `#57534E` | `#FFFFFF` | `#CFCAC0` (dashed) | hollow dot |
| `completed` | `เรียบร้อย` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `Check` 12px |
| `completed_with_issues` | `เสร็จ (มีประเด็น)` | `#B45309` | `#FEF9EE` | `#FDE68A` | `AlertCircle` 12px |
| `skipped` | `ข้ามรอบ` | `#6B655E` | `#F2F0EB` | `#E6E3DC` | `Minus` 12px |
| **Snapshot Status** | | | | | |
| `draft` | `Draft (ยังไม่เผยแพร่)` | `#B45309` | `#FEF9EE` | `#FDE68A` | `FileEdit` 12px |
| `published` | `Published` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `CheckCircle2` 12px |
| **Action Item Status** | | | | | |
| `open` | `รอติดตาม` | `#B45309` | `#FEF9EE` | `#FDE68A` | `Flag` 12px |
| `done` | `ดำเนินการแล้ว` | `#15803D` | `#ECFDF3` | `#BBF7D0` | `Check` 12px |
| **Visibility (Editors Only, Never in Meeting Mode)** | | | | | |
| `team_internal` | `Internal` | `#475569` | `#F1F5F9` | `#CBD5E1` | `Lock` 12px |

### 3.4 Carry-Over Badges & Blocker Age Pills

- **Carry-Over Badge** (applies ONLY to `todo | in_progress | blocked` tasks and `open | in_progress` issues in `active` or `maintenance` workstreams where `carry_over_count >= 1`; NEVER displayed on `backlog` tasks, `done`/`resolved` items, or `archived` workstreams):
  - Format: `font-mono tabular-nums text-[11px] font-medium px-1.5 py-[2px] rounded-[4px] border`
  - `carry_over_count === 1`: `ค้าง 1W` — `#57534E` on `#F2F0EB`, border `#E6E3DC`
  - `carry_over_count === 2`: `ค้าง 2W` — `#B45309` on `#FEF9EE`, border `#FDE68A`
  - `carry_over_count >= 3`: `ค้าง 3W+` (exact number, e.g. `ค้าง 4W`) — `#B91C1C` on `#FEF2F2`, border `#FECACA`
- **Blocker Age Pill** (computed live from `opened_at` in `Asia/Bangkok` calendar days, or frozen as `age_days` at snapshot date on historical replays):
  - Format: `เปิดวันนี้` (`age_days === 0`) or `ค้าง X วัน` (`age_days >= 1`, `tabular-nums`), paired adjacent to a structured `รอ: <waiting_on>` stone chip (`#F2F0EB` fill, `#171717` ink).
  - Escalation scale: `0–2 วัน` (`#6B655E` neutral) → `3–6 วัน` (`#B45309` ochre) → `≥ 7 วัน` (`#B91C1C` brick).

### 3.5 Swiss Editorial Data Tables

- Container: `#FFFFFF` surface, `1px solid #E6E3DC`, `rounded-[8px]`, `overflow-x-auto`.
- Header (`thead`): `#F2F0EB`, `height: 36px`, `text-[11px] font-semibold text-ink-secondary`, `border-b border-default`. Stickied on tall tables (`sticky top-0 z-10`).
- Body rows (`tbody tr`): `#FFFFFF` (zero zebra striping), `min-height: 46px`, `padding: 10px 14px`, `border-b border-subtle`, hover `#FAF9F6`.
- Numeric columns (`%`, dates, day counts, alias codes) align cleanly with `font-mono tabular-nums`.
- Inline interactive cells (Cycle stage dropdown, Reconciliation pill menu, Task status toggle) show a crisp `1px solid #CFCAC0` hover outline for `admin`/`editor`, and degrade gracefully to static editorial text/pills for `viewer` and in **Meeting Mode**.

### 3.6 12-Week Routine Consistency Strip (Zero-Chart Visual Craft)

Used in Procurement Workstream Detail (full 12 weeks) and condensed to 4 recent weeks inside the Procurement Workstream Health Card.

```text
12-WEEK ROUTINE CONSISTENCY (W40 – W51 · 11/12 ปกติ · 1 มีประเด็น)
┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐
│ ✓ │ │ ✓ │ │ ✓ │ │ — │ │ ✓ │ │ ✓ │ │ ! │ │ ✓ │ │ ✓ │ │ ✓ │ │ ✓ │ │ ○ │
└───┘ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘
 W40               W43               W46               W49         W51*
```

- **Cell Geometry**: `24px × 24px` (Desk), `30px × 30px` (Meeting Mode), `4px` radius, `4px` gap (`flex-nowrap`). Current selected week shows `2px solid #1E3A5F` focus ring with `1px` offset.
- **Color + Glyph Redundancy (WCAG 1.4.1)**:
  - `completed`: `#ECFDF3` fill, `1px solid #86EFAC`, `#15803D` `Check` (`13px`)
  - `completed_with_issues`: `#FEF9EE` fill, `1px solid #F59E0B`, `#B45309` `AlertCircle` (`13px`)
  - `pending`: `#FFFFFF` fill, `1px dashed #CFCAC0`, hollow dot (`#8A847C`)
  - `skipped`: `#F2F0EB` fill, `1px solid #E6E3DC`, `#8A847C` `Minus` (`12px`)
  - No run yet (before creation): `#F8F7F4` fill, `1px solid #EDEAE4`, empty
- **Interaction**: Hover/focus opens a crisp `#FFFFFF` popover (`--shadow-popover`) showing `week_key`, date range, status pill, performer name, completed steps (e.g., `5/5`), and anomaly note excerpt. Clicking selects that week's run in the Checklist panel below.

### 3.7 Empty, Loading, Error & Signed-URL Expiry States

| State | Visual Specification | Role / Behavior Rule |
|---|---|---|
| **Empty State** | Centered frame inside `#FAF9F6` with `1px dashed #CFCAC0`, `rounded-[8px]`, `py-8 px-6`. One `20px` Lucide icon (`#8A847C`), 1 short Thai/EN title (`14px medium`), 1 helper line (`12px #6B655E`), optional 1 primary/secondary CTA. | Action CTA renders ONLY for `admin`/`editor` (hidden for `viewer` and in Meeting Mode, e.g., `"ยังไม่มีรายการติดปัญหาในสัปดาห์นี้"`). |
| **Loading Skeleton** | Layout-matched matte `#F2F0EB` rectangles with calm `opacity` breathing (`0.55 ↔ 1.0`, `1.6s ease-in-out`). **No** diagonal glossy shimmer sweeps, **no** blocking full-screen spinner. | Preserve exact card/table heights to eliminate CLS when streaming Server Components. |
| **Error Banner** | `#FEF2F2` surface, `1px solid #FECACA`, `3px` solid `#B91C1C` left bar, `AlertTriangle` (`16px`), concise Thai message + `[ลองโหลดใหม่]` secondary button. | Never dump raw Postgres/Supabase error strings to UI. |
| **Signed-URL Expiry (15-min TTL)** | During long meetings, if an `<img src={signedUrl}>` returns `403`/`400`, client image component silently calls `POST /api/deliverables/signed-urls` once to mint fresh 15-min URLs while holding a calm `#F2F0EB` placeholder; falls back to `[โหลดภาพใหม่]` button if offline. If a historical snapshot references a deleted object (`null` signed URL), render a calm neutral frame: `"ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว"`. | Preserves private bucket security without breaking a 60-minute boardroom review or historical replay. |
| **Supabase 7-Day Pause Notice** | Dedicated warm-neutral full-card status notice when DB connection times out after long holidays: `"ระบบฐานข้อมูลพักการทำงานอัตโนมัติหลังไม่มีการใช้งานเกิน 7 วัน — แจ้ง Admin กด Resume ใน Supabase Dashboard (ใช้เวลา ~1 นาที)"`. | Prevents panic during Songkran / New Year return weeks. |

---

## 4. Application Shell, Navigation & Invite-Only Auth Screens

### 4.1 Desktop App Shell (`>= 1280px`)

```text
+--------------------+--------------------------------------------------------------------+
| [Cadence]          | Weekly Review       [< W49 | W50 | W51 · 14-20 ธ.ค. ▾ | ● Live]    |
| Internal Tracker   | [Executive | Operational]  [Mask Aliases] [Meeting Mode] [PDF ▾]   |
+--------------------+--------------------------------------------------------------------+
| PRIMARY            |                                                                    |
| [■] Weekly Review  |   (Scrollable #F8F7F4 Canvas, max-width 1280px, px-8 py-6)         |
| [ ] Workstreams    |                                                                    |
|     · Procurement  |   [ Editorial Sections Stacked with 24px Vertical Rhythm ]         |
|     · Partnership  |                                                                    |
|     · IT Asset     |                                                                    |
|     · Sub-contract |                                                                    |
| [ ] Deliverables   |                                                                    |
| [ ] Blockers   (3) |                                                                    |
|                    |                                                                    |
| ────────────────── |                                                                    |
| [ ] Settings  (Adm)|                                                                    |
|                    |                                                                    |
| [PN] Peerapon N.   |                                                                    |
| Admin · Operational|                                                                    |
+--------------------+--------------------------------------------------------------------+
```

- **Left Rail (`236px`)**: `#F2F0EB` subtle background separated by `1px solid #E6E3DC` right border. Active item uses `#FFFFFF` pill with `1px solid #E6E3DC`, `#1E3A5F` ink/icon, and `600` weight. Nested active workstreams (`active` + `maintenance`, excluding `archived`) show a `6px` semantic health dot on the right for instant peripheral awareness.
- **Sticky Contextual Topbar (`56px`)**: `#FFFFFF`, `1px solid #E6E3DC` bottom rule. Houses page title, route-specific controls (Week Selector, View Switcher, Alias Mask, Meeting Mode, PDF Export).
- **Responsive Breakpoints**:
  - `>= 1280px` (Desktop & 1080p Projector): Full `236px` rail + 4-column Workstream Grid + 3-column Weekly Diff.
  - `1024px–1279px` (Compact Laptop / Tablet Landscape): Collapsible `64px` icon rail (expandable overlay) + 2×2 Workstream Grid + 3-column Weekly Diff.
  - `< 1024px` (Mobile / Quick Review): Top bar with slide-over navigation drawer, single-column stacked cards, horizontally scrollable Week Selector & Cycle Matrix with sticky first column (`Distributor`).

### 4.2 Invite-Only Auth & Onboarding Layout (Locked: Option A — Email/Password + TOTP 2FA + Zero-SMTP Link Copy)

Single centered `#FFFFFF` card (`max-w-[400px]`, `1px solid #E6E3DC`, `p-8`, `rounded-[8px]`) on `#F8F7F4` canvas. Minimal wordmark `Cadence` + subtitle `"ระบบติดตามงานรายสัปดาห์ (Invite-Only)"`. Zero public sign-up link, zero Magic Link / Email OTP controls, zero external SMTP dependency, and zero marketing illustrations.

1. **Daily Sign-In (`/login`)**:
   - Clean vertical stack: `Email` input + `Password` input (with subtle `Eye` / `EyeOff` reveal toggle) + full-width primary `#1E3A5F` button `[เข้าสู่ระบบ]`.
   - Quiet helper note below form: `"หากลืมรหัสผ่าน กรุณาติดต่อ Admin เพื่อรับลิงก์รีเซ็ต"` (zero unauthenticated email-reset spam vector).
   - **Optional TOTP 2FA Step (`aal1 -> aal2`)**: If the user has enrolled an authenticator app (Microsoft / Google Authenticator), the card transitions cleanly in-place to a 6-digit monospace TOTP input (`font-mono text-center text-[20px] tracking-[0.25em]`) + `[ยืนยันรหัส 6 หลัก]`.
2. **Anti-Prefetch Invite & Password-Reset Landing (`/auth/accept-invite?token_hash=...&type=invite|recovery`)**:
   - **Critical Anti-Prefetch UX**: Because links are sent via Microsoft Teams or LINE (whose preview bots and Microsoft Defender Safe Links automatically `GET` pasted URLs), `GET /auth/accept-invite` renders a calm static confirmation card and performs **zero** token verification on page load.
   - Step 1 (Human Confirmation): Card displays `"ได้รับคำเชิญเข้าร่วม Cadence"` (or `"ตั้งรหัสผ่านใหม่"`) with a single primary button `[ยืนยันการเข้าร่วมและตั้งรหัสผ่าน]`.
   - Step 2 (Set Password): Clicking submits `verifyOtp({ token_hash, type })`, strips query parameters via `history.replaceState`, and reveals New Password (`>= 12` characters with live strength/length checklist) + Confirm Password + optional `"เปิดใช้งาน 2FA (Authenticator App)"` QR setup step.
3. **Admin Invite & Reset Copy Modal (`/settings`)**:
   - Admin selects `Email`, `Full Name`, `Role` (`admin | editor | viewer`), and `Viewer Tier` (`manager | head_of_procurement`, auto-setting `default_view`) -> clicks `[สร้างลิงก์เชิญสมาชิกใหม่]`.
   - Modal renders the single-use `/auth/accept-invite?token_hash=...` URL inside a `#F2F0EB` monospace copy well with 1-click `[คัดลอกลิงก์เชิญชวน]` and a warning caption: `"คัดลอกลิงก์ใช้ครั้งเดียวนี้ส่งให้สมาชิกผ่าน Teams หรือ LINE (ลิงก์จะไม่แสดงซ้ำหลังปิดหน้าต่าง)"`. Password reset uses the identical modal pattern (`[สร้างลิงก์รีเซ็ตรหัสผ่าน]`).

---

## 5. Screen-by-Screen Layout & Interaction Blueprints

### 5.1 Weekly Review (`/weekly` & `/weekly/[weekKey]`)

#### A. Week Selector & Viewer Landing Behavior (Locked: Latest Published Default + 1-Click Live Tab)

```text
Week Selector Anatomy:
[ ← ] [ W48 ] [ W49 ] [ W50 ] [ ● W51 · 14–20 ธ.ค. ▾ ]  |  [ ● Live · สัปดาห์นี้ ]
        │       │       │              │                           │
     Published (muted)  │     Active Selection (#1E3A5F)      Current ISO Week
                        └─ Dropdown opens older weeks (< W48)
```

- **History Strip**: Displays up to 4 recent ISO weeks (`W48..W51`) + overflow dropdown (`ประวัติย้อนหลัง ▾`) + hairline vertical divider + `Live · สัปดาห์นี้` pill.
- **Status Indicator inside Pill**: Published weeks show a small `#16A34A` dot; Draft weeks (visible ONLY to `admin`/`editor`) show `#D97706` dot + `Draft` micro-tag; `Live` shows a static `#1E3A5F` solid dot (no pulsing animation).
- **Viewer Mid-Week Landing (Locked: Latest Published Default)**:
  - When a `viewer` (Manager or Head of Procurement) opens `/weekly` without an explicit `weekKey`, the route ALWAYS resolves to the **most recent `published` snapshot** (e.g., `2026-W50`).
  - A slim `#EEF2F6` context strip (`36px`, `1px solid #C5D1DF`) sits directly beneath the topbar:
    `กำลังดูสรุปรอบล่าสุด (2026-W50) · เผยแพร่เมื่อ 20 ธ.ค. 2026` + prominent 1-click button `[ดูความคืบหน้าสดสัปดาห์นี้ (Live) →]`.
  - Clicking `[Live · สัปดาห์นี้]` (either in the banner or in the Week Selector) switches seamlessly to live `leadership_visible` items (strictly RLS-enforced), displaying a calm warm-ochre context pill `"Live · สัปดาห์ 2026-W51 (ยังไม่ปิดรอบสรุป)"` and a 1-click `[กลับไปสรุปรอบล่าสุด (W50)]` link.
  - **Cold-Start Fallback**: If zero `published` snapshots exist yet, gracefully renders `Live` mode (`leadership_visible` only) with a calm notice: `"ยังไม่มีสรุปรอบสัปดาห์ที่เผยแพร่ — กำลังแสดงข้อมูลความคืบหน้าปัจจุบัน (Live)"`.
  - **Draft Route Protection**: If a `viewer` navigates directly to `/weekly/[weekKey]` for a `draft` or non-existent week, the server quietly redirects to Latest Published without revealing draft existence.
- **Admin / Editor Landing**: Always lands on `Live` (or active `Draft` if one is in progress for the current/prior week), with a subtle reminder pill on or after `workspace_settings.weekly_meeting_day` (`พร้อมสรุปรอบสัปดาห์ {week_key} แล้ว`).

#### B. Executive View Layout Blueprint (Head of Procurement Default)

```text
+---------------------------------------------------------------------------------+
| Weekly Review   [← W49 | W50 | ● W51 (14–20 ธ.ค.) ▾ | Live]                     |
| [● Executive | Operational]   [EyeOff Mask Aliases]  [Meeting Mode]  [PDF ▾]    |
+---------------------------------------------------------------------------------+
| ┃ FOLLOW-UP FROM PREVIOUS WEEKS (2 open)                       [ดูทั้งหมด ↗]     |
| ┃  [ ] Head of Procurement: ยืนยันกรอบส่ง Partner Meeting Q4   Partnership · W50|
| ┃  [ ] Manager: ตรวจชื่อ Vendor กลุ่มก่อสร้างหลังแก้ Dim       Procurement · W50|
+---------------------------------------------------------------------------------+
| WEEKLY HEADLINE · 2026-W51                                 ● Published 20 ธ.ค.  |
| "Procurement ขึ้น Vendor Dim Table และคลีนรายชื่อไทยครบตามรอบแล้ว;              |
|  Partnership ตรวจเงื่อนไข Matched 8/12 เจ้า เหลือเร่งเคลียร์ Mismatch 2 เจ้า"     |
+---------------------------------------------------------------------------------+
| WORKSTREAMS OVERVIEW (4)                                                        |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ |
| | Procurement ●OK | | Partnership ●RSK| | IT Asset    ●OK | | Sub-contract●RSK| |
| | Star Schema     | | Q4 Rebate Cycle | | 10Y Archive     | | Active Dev      | |
| | 75%  ━━━━━━━━── | | 8/12 Matched    | | 100% ━━━━━━━━━━ | | 40%  ━━━━────── | |
| | Clean W51: ✓    | | Mismatch 2 ·    | | Maintenance     | | Blocker: 1 ราย  | |
| | [✓][✓][!][✓]    | | พร้อมส่ง Head 6 | | Stable          | | ค้าง 6 วัน (IT) | |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ |
+---------------------------------------------------------------------------------+
| FEATURED DELIVERABLES (3)                                      [เปิดแกลเลอรี ↗] |
| +---------------------+ +---------------------+ +-----------------------------+ |
| | [16:10 Thumbnail]   | | [16:10 Before/After]| | [↗ External Power BI Link]  | |
| | Vendor Dim Schema   | | PO Overview Redesign| | Partnership Q4 Workspace    | |
| | Procurement · W51   | | Procurement · W51   | | เปิดไฟล์บน SharePoint ↗     | |
| +---------------------+ +---------------------+ +-----------------------------+ |
+---------------------------------------------------------------------------------+
| COMPLETED (5)              | CARRY-OVER & KEY ACTIVE (3)  | BLOCKERS (2)        |
| ✓ แยก Vendor Dim Table     | • หน้า PO Summary   [ค้าง 2W]| ! รอ IT เปิดสิทธิ์ DB|
|   Procurement              |   Procurement                |   รอ: IT · [ค้าง 6 วัน]|
| ✓ คลีน Vendor ไทย W51      | • ตรวจเงื่อนไข DIST-04       | ! PO ปลายเดือนไม่เข้า|
|   Procurement (Routine)    |   Partnership       [ค้าง 1W]|   รอ: Dist · [ค้าง 3 วัน]|
| ✓ ปิดหน้า Summary Phase 1  | • Mapping ผรม. ชุดที่ 2       |                     |
|   Sub-contract             |   Sub-contract               |                     |
+----------------------------+------------------------------+---------------------+
| COMMENTS & MEETING DECISIONS (2)                        [+ เพิ่มความเห็น / Flag] |
+---------------------------------------------------------------------------------+
```

#### C. Executive View vs. Operational View Visual Diff Matrix

Switching `[Executive | Operational]` updates the view instantly in-place (preserving selected `weekKey` and `maskAliases` state; historical published weeks replay BOTH views from the complete `leadership_payload` JSONB).

| Page Zone | Executive View (Boardroom / Head of Procurement) | Operational View (Working / Manager / Team) |
|---|---|---|
| **Follow-up Banner** | Top pinned card showing open `action_items` only (`max 3` visible + expand). | Full open `action_items` with inline mark-done checkboxes (Admin/Editor) and `+ Add Action Item` trigger. |
| **Weekly Headline** | Prominent `18px` editorial statement (`#FFFFFF` card, `3px` left `#1E3A5F` bar). | Same headline + collapsible `Snapshot Internal Notes` panel (strictly Admin/Editor, NEVER Viewer, NEVER Meeting Mode). |
| **Workstreams Grid** | 4 clean KPI cards: Health pill, Phase, `%` + `4px` bar, 1-line cadence highlight (`Matched 8/12`, `Clean W51: ✓`). | Same 4 cards + expandable milestone progress preview, active task count (`Done/Total`), and direct quick-jump links to tabs. |
| **Visual Deliverables** | **Featured deliverables only** (max 3–4 highlighted items) for visual focus. **Source of truth**: `draft` and `published` snapshots (UI, Meeting Mode, and Print PDF) resolve featured picks strictly from `weekly_snapshots.featured_deliverable_ids` (overriding frozen `leadership_payload.deliverables[i].is_featured` after post-publish edits); `Live` mode reads `deliverables.is_featured`. | **All** deliverables added during that week (with star toggle for Admin/Editor — updating `deliverables.is_featured` in Live mode or `weekly_snapshots.featured_deliverable_ids` on snapshots — plus `+ อัปโหลดภาพชิ้นงาน` CTA). |
| **Cadence Summary Strip** | Condensed inline inside Workstream cards (no tables). | Dedicated collapsible **Operational Cadence Accordion** showing (1) Procurement's full weekly Routine Run checklist + anomaly notes + 12-week strip, and (2) Partnership's compact 7-Stage Cycle Matrix filterable by `Mismatch` / `Pending`. |
| **3-Column Weekly Diff** | High-signal summary: top completed milestones/deliverables, carry-over items (`>= 1W`) & key deliverables, and High/Critical or aged blockers (plus escalated `completed_with_issues` routine anomalies). | Complete itemized list: every completed task/resolved issue in the week's delta, every active committed task (`todo/in_progress/blocked` — never `backlog`) sorted by `carry_over_count DESC`, every open/in-progress issue with category, severity, `waiting_on`, and `เปิดวันนี้ / ค้าง X วัน` (plus escalated `completed_with_issues` routine anomalies). |
| **`team_internal` Items** | Hidden for `viewer`; hidden in Meeting Mode. (Admin/Editor can optionally toggle `"แสดง Internal"` only outside Meeting Mode.) | Shown with `#F1F5F9` slate stripe + `[Lock] Internal` badge for Admin/Editor outside Meeting Mode; strictly absent from DB response for `viewer` (RLS) and hard-unmounted in Meeting Mode. |

#### D. Weekly Snapshot Lifecycle UI (Admin / Editor Only)

1. **Live Week Toolbar Action**: Primary button `[เตรียมสรุปรอบสัปดาห์]` opens a compact popover allowing the editor to confirm **Current ISO Week** (`2026-W52`) OR select the **Previous Unpublished ISO Week** (`2026-W51`) for Monday-morning wrap-ups.
2. **Draft State Banner** (`#FEF9EE`, `1px solid #FDE68A`):
   - Left: `[FileEdit] Draft · 2026-W51 — เฉพาะทีมที่มองเห็น (Leadership ยังไม่เห็นจนกว่าจะเผยแพร่)`
   - Right: `[Preview Meeting Mode]` (safe boardroom rehearsal with `team_internal` stripped), `[อัปเดตข้อมูลล่าสุดเข้า Draft]` (re-calls `prepare_weekly_draft` to refresh staged live preview while preserving `headline`, `snapshot_internal_notes.notes`, and featured picks), and primary `[เผยแพร่และปิดรอบสัปดาห์]`.
   - Clicking `[เผยแพร่และปิดรอบสัปดาห์]` validates `headline.trim().length >= 5` and opens a concise confirmation modal previewing: `"ยืนยันเผยแพร่สรุป 2026-W51? ปิดงาน 5 รายการ · ยกยอดงานค้าง 4 รายการ (+1 สัปดาห์) · ปัญหาเปิดอยู่ 2 รายการ (ไม่รวมงานใน Backlog และ Workstream ที่ Archived)"`.
3. **Post-Publish Editorial Amendment**:
   - On a `published` week, Admin/Editor sees a quiet secondary button `[แก้ไขหมายเหตุหลังเผยแพร่]`.
   - Allows editing ONLY `weekly_snapshots.headline`, `weekly_snapshots.featured_deliverable_ids` (subset of captured `leadership_visible` deliverables), `snapshot_internal_notes.notes`, and appending `action_items`/`comments`. Keeps `status = 'published'` and frozen `leadership_payload` / `internal_payload` strictly immutable, accompanied by a calm note: `"สถานะยังคง Published และข้อมูลผลงาน/ตัวเลขที่บันทึกไว้จะไม่เปลี่ยนแปลง (ไม่นับค้างรอบซ้ำ)"`. If `updated_at > published_at + 1 minute`, displays subtle metadata `"แก้ไขหมายเหตุล่าสุดเมื่อ {date}"` beside `"เผยแพร่เมื่อ {published_at}"`.

---

### 5.2 Meeting Mode (Screen-Share Safe Boardroom Presentation)

Triggered via `[Presentation] Meeting Mode` button in the topbar or keyboard shortcut `M` (outside form inputs).

#### Exact Layout & Safety Transformations

```text
+-------------------------------------------------------------------------------------+
| [Cadence]  2026-W51 (14–20 ธ.ค. 2026)        [● Meeting Safe · ซ่อน Internal แล้ว]    |
|            Section 2 / 5 : Workstreams       [Executive | Operational]              |
+-------------------------------------------------------------------------------------+
|                                                                                     |
|    (Sidebar Rail = 0px Unmounted · Container Expanded to 1440px · Base = 16.5px)    |
|    (Zero +Add / Edit / Delete / Settings / Publish Controls Anywhere in DOM)        |
|    (ALL team_internal Rows & snapshot_internal_notes HARD-UNMOUNTED, Even on Draft) |
|                                                                                     |
|    +--------------------+ +--------------------+ +--------------------+ +---------+ |
|    | Procurement    ●OK | | Partnership   ●RSK | | IT Asset       ●OK | | Sub-con | |
|    | 75%  ━━━━━━━━━━─── | | 8/12 Matched       | | 100% ━━━━━━━━━━━━━ | | 40%     | |
|    | Clean W51: ✓ Done  | | Mismatch 2 เจ้า    | | Maintenance        | | Block 1 | |
|    +--------------------+ +--------------------+ +--------------------+ +---------+ |
|                                                                                     |
|                                       ┌───────────────────────────────────────────┐ |
|                                       │ [←] 02/05 [→] │ [EyeOff Mask: ON] │ [Esc] │ |
|                                       └───────────────────────────────────────────┘ |
+-------------------------------------------------------------------------------------+
```

1. **Zero-Leakage Hard Safety Rule**:
   - Activating Meeting Mode enables a client + server-safe presentation filter (`meetingSafe = true`) that **omits** every `visibility === 'team_internal'` entity AND completely **unmounts** the `snapshot_internal_notes` component tree before render — even when an `admin` or `editor` is presenting a `Live` week or rehearsing a `draft` snapshot!
   - Top bar displays a subtle green shield indicator: `● Meeting Safe · ซ่อน Internal แล้ว` (or `● Draft Preview · ซ่อน Internal แล้ว` on a draft snapshot).
2. **Chrome & Controls Stripping**:
   - Left navigation rail completely unmounts (`width: 0`).
   - All mutating UI controls (`+ Add`, `Edit`, `Delete`, inline status/stage dropdowns, `Prepare Draft`, `Publish`, `Settings`, `Edit Published Notes` / `แก้ไขหมายเหตุหลังเผยแพร่`) are removed from the DOM; inline dropdowns render as clean read-only status pills.
   - Only read-only presentation interactions remain active: opening a Deliverable Lightbox / Before-After slider, switching `Executive | Operational`, toggling `Mask Aliases`, opening Print PDF, and clicking into a Workstream Detail (which stays locked inside Meeting Mode until explicitly exited!).
3. **1-Click Mask Aliases Toggle**:
   - Accessible directly in the bottom-right floating dock (`--shadow-dock`, `#FFFFFF`, `1px solid #E6E3DC`) or via keyboard shortcut `A`.
   - When active (`Mask: ON`, `#1E3A5F` pill with `EyeOff` icon), every Partnership Distributor `display_name` swaps instantly to `alias_code` (`DIST-01`) across cards, Weekly Diff items, Cycle Matrix rows, and Print PDF links. Hovering a masked alias NEVER reveals the real name in a tooltip!
4. **Projector Legibility Bump (1080p TV / 3–5m Distance)**:
   - Body `14px → 16.5px`, KPI `20px → 26px`, Headline `18px → 23px`, Table cells `13px → 15px`.
   - `--ink-secondary` deepens from `#57534E` to `#44403C`; border contrast tightens to `#D6D1C7`.
   - Section vertical rhythm expands from `24px → 32px` to prevent visual crowding on large displays.
5. **Keyboard Navigation Contract**:
   - `→` / `←` (or `PageDown` / `PageUp`): Steps cleanly through ordered presentation anchors with `scrollIntoView({ behavior: 'smooth', block: 'start' })` and a subtle left-margin active section rule (`2px solid #1E3A5F`):
     1. `01 / 05` — Follow-up & Weekly Headline
     2. `02 / 05` — Workstreams Overview Grid
     3. `03 / 05` — Visual Deliverables Showcase
     4. `04 / 05` — Weekly Diff & Blockers
     5. `05 / 05` — Cadence & Cycle Highlights (Operational view) / Meeting Comments
   - When inside `/workstreams/[slug]` in Meeting Mode, `← / →` cycles across Workstream Tabs (or switches between active Workstreams via `Shift + ← / →`).
   - `A` = Toggle Mask Aliases · `V` = Toggle Executive/Operational · `Esc` = Exit Meeting Mode (closes lightbox first if open).

---

### 5.3 Workstream Detail Workspace (`/workstreams/[slug]`)

#### A. Header & Tab Architecture

```text
+---------------------------------------------------------------------------------+
| Workstreams / Partnership Dashboard                                             |
| Partnership Dashboard    [● เฝ้าระวัง · At Risk]  [Active]     Owner: คุณ (Admin)|
|                                       [เปิด Dashboard ↗] [Mask Aliases] [Meeting]|
+---------------------------------------------------------------------------------+
| Overview & Deliverables | Milestones & Tasks (14) | Blockers (2) | Cycle Matrix |
|                         ^ 2px solid #1E3A5F active underline                    |
+---------------------------------------------------------------------------------+
```

- Tabs shown dynamically based on `workstreams.enabled_modules` JSONB:
  - Always shown: `Overview & Deliverables`, `Milestones & Tasks`, `Issues & Blockers`.
  - Conditional modules: `Weekly Routine Log` (pre-enabled on **Procurement Dashboard**), `Cycle Matrix` (pre-enabled on **Partnership Dashboard**). Both can be toggled per workstream in Workstream Settings (`admin`/`editor`).

#### B. Tab 1 — Overview & Deliverables
- **Top 2-Column Editorial Grid (`8fr / 4fr`)**:
  - Left: Workstream description, Current Phase callout, Milestone completion bar (`6px` flat `#1E3A5F`), and recent key updates.
  - Right: Quick metadata card (Owner, Status, External primary link button `[เปิด Power BI / SharePoint ↗]`, Enabled Modules pills).
- **Deliverables Grid**: 3-column visual gallery (`16:10` image cards + link cards), filterable by `All / Screenshots / Before-After / Links`, with `[+ อัปโหลด / วางภาพ (Ctrl+V)]` opening the Quick Redact Canvas Modal (`Section 5.4`).
- **Workstream & Snapshot Comments Composer (`leadership_visible` vs `team_internal` Safety Rule)**: Scoped feedback thread with `leadership_visible` vs `team_internal` selector for `admin`/`editor` (`viewer` is locked to `leadership_visible`, and composer is hidden in Meeting Mode). **Hard Privacy Guardrail**: Selecting `visibility = 'team_internal'` immediately disables and unchecks (hides) the `[แท็กเป็นรายการติดตาม (Follow-up Action Item)]` (`is_followup_flag`) checkbox with helper text `"เฉพาะคอมเมนต์แบบ Leadership Visible เท่านั้นที่สร้าง Action Item ได้"` so `team_internal` text can never leak into viewer-readable `action_items`.

#### C. Tab 2 — Milestones & Tasks (Strict Separation of Active Week vs. Backlog)

```text
+---------------------------------------------------------------------------------+
| MILESTONES ROADMAP (3)                                          [+ New Milestone]|
| [● Phase 1: Data Model · 100% · เสร็จแล้ว]  [● Phase 2: Vendor Dim · 75% · 28 ธ.ค.]|
+---------------------------------------------------------------------------------+
| CURRENT WEEK & COMMITTED TASKS (6)        [Filter: Status ▾]  [+ เพิ่มงานสัปดาห์นี้]|
| ------------------------------------------------------------------------------- |
| Status        | Task Title & Milestone             | Owner | Due    | Carry-Over|
| [กำลังทำ ▾]   | สร้างหน้า PO Summary รายเดือน       | BA    | 20 ธ.ค.| [ค้าง 2W] |
|               | Phase 2: Vendor Dim                |       |        |           |
| [ติดปัญหา ▾]  | เชื่อมสิทธิ์ View SAP_PO_V2         | คุณ   | 18 ธ.ค.| [ค้าง 1W] |
| [รอดำเนินการ▾]| ตรวจสอบยอดรวมแผนกซ่อมบำรุง [Lock Int]| BA    | 22 ธ.ค.| —         |
| [เสร็จแล้ว ▾] | แยก Vendor Dimension Table         | คุณ   | 16 ธ.ค.| —         |
+---------------------------------------------------------------------------------+
| ▾ BACKLOG — แผนงานอนาคต (5 รายการ · ไม่นับ carry-over รอบสัปดาห์)   [+ เพิ่ม Backlog]|
|   (Subtle #FAF9F6 inset frame, 1px solid #E6E3DC — collapsed or softly muted)   |
| ○ Backlog | ทำหน้าวิเคราะห์ Lead Time ซัพพลายเออร์ · Phase 3    [ดึงเข้าสัปดาห์นี้ →]|
| ○ Backlog | เพิ่มตัวกรองเปรียบเทียบงบประมาณรายไตรมาส · Phase 3  [ดึงเข้าสัปดาห์นี้ →]|
+---------------------------------------------------------------------------------+
```

- **Why the Structural Split Matters**: Separating `Active / Committed` (`todo | in_progress | blocked | done`) from `Backlog` (`backlog`) makes the weekly follow-up board crisp and truthful. Backlog items NEVER display carry-over badges and never inflate weekly carry-over counts until an editor clicks `[ดึงเข้าสัปดาห์นี้ →]` (transitions `status` from `backlog` → `todo`).
- Inline controls: clicking a status pill opens a compact menu; `done` items softly dim ink to `#6B655E` with subtle strike-through optional (prefer clean green `✓` badge without heavy strikethrough so Thai text stays legible).

#### D. Tab 3 — Issues & Blockers (`waiting_on` + Live Age in Days)

- Filter bar: `[เปิดอยู่ (2)] [กำลังแก้ (1)] [แก้ไขแล้ว (6)]` + Category dropdown (`bug | data_quality | dependency | scope_change`) + Severity dropdown (`low | medium | high | critical`) + `[+ แจ้งปัญหา / Blocker]`.
- Table / Structured List Columns:
  1. `Severity & Status` (color-coded square + status pill)
  2. `Issue / Description` (title, category chip e.g. `Data Quality`, optional `[Lock] Internal` badge)
  3. `Waiting On` (crisp `#F2F0EB` chip: `รอ: IT`, `รอ: Distributor`, `รอ: Procurement User`, `รอ: Internal`)
  4. `Age & Carry-Over` (`ค้าง 6 วัน` escalating stone→ochre→brick + `ค้าง 1W` if carried over)
  5. `Resolution` (inline `Resolve` action opening a quick `resolution_note` input; resolved issues display their resolution note and `resolved_at` timestamp cleanly).

#### E. Tab 4 — Weekly Routine Log *(Pre-enabled on Procurement Dashboard)*

```text
+---------------------------------------------------------------------------------+
| WEEKLY ROUTINE · คลีนข้อมูลชื่อ Vendor ภาษาไทยก่อน Scheduled Refresh              |
|                                                           [แก้ไขขั้นตอน Template] |
+---------------------------------------------------------------------------------+
| 12-WEEK CONSISTENCY (W40 – W51 · สำเร็จ 10 · มีประเด็น 1 · รอทำ 1)                |
| [✓][✓][✓][—][✓][✓][!][✓][✓][✓][✓][○]   ← คลิกช่องสัปดาห์เพื่อดูบันทึกย้อนหลัง     |
| W40         W43         W46         W49   W51*                                  |
+---------------------------------------------------------------------------------+
| ACTIVE RUN: 2026-W51 (14–20 ธ.ค. 2026)     Status: [เสร็จ (มีประเด็น) ▾]          |
| ------------------------------------------------------------------------------- |
| [x] 1. ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์               ✓ BA · 18 ธ.ค.    |
| [x] 2. คัดแยกและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน              ✓ BA · 18 ธ.ค.    |
| [x] 3. อัปเดต Vendor Dimension Mapping Table                    ✓ คุณ · 18 ธ.ค.   |
| [x] 4. ตรวจสอบรอบ Scheduled Refresh และความถูกต้องของตัวเลข      ✓ คุณ · 18 ธ.ค.   |
| [x] 5. บันทึกหมายเหตุประเด็นผิดปกติ (ถ้ามี) และยืนยันพร้อมใช้งาน   ✓ คุณ · 18 ธ.ค.   |
| ------------------------------------------------------------------------------- |
| ANOMALY / RUN NOTES (บังคับกรอกเมื่อ "เสร็จ (มีประเด็น)" หรือ "ข้ามรอบ")            |
| ┌─────────────────────────────────────────────────────────────────────────────┐ |
| │ พบ Vendor เปลี่ยนชื่อภาษาไทย 3 ราย อัปเดต Mapping ใน Dim Table เรียบร้อยแล้ว     │ |
| └─────────────────────────────────────────────────────────────────────────────┘ |
|                                                        [+ สร้าง Issue ติดตามต่อ]  |
+---------------------------------------------------------------------------------+
```

- **Auto-Create Run UX**: Opening the current week as `admin`/`editor` automatically ensures a `pending` run from the active `routine_template` (copying an independent `step_states` snapshot). For `viewer`, if no run exists yet, renders a calm read-only placeholder (`รอดำเนินการ · 0/5 ขั้นตอน`) without triggering any DB write.
- **Escalation Cue**: Selecting `completed_with_issues` (requires `notes >= 5 chars`) tints the run card header subtly (`#FEF9EE` / `#FDE68A`), auto-escalates an anomaly card tagged `Routine · Procurement` into Weekly Diff's **Blockers** column, and exposes `[+ สร้าง Issue ติดตามต่อ]` to promote recurring anomalies into `issues` (`category = 'data_quality'`).
- **Template Edit Safety**: Editing `routine_templates` opens a side drawer with a calm notice: `"การแก้ขั้นตอนจะมีผลกับสัปดาห์ใหม่เท่านั้น บันทึกย้อนหลังของสัปดาห์ก่อนหน้าจะคงเดิม"`. If the current week already has an open `pending` run, a non-intrusive banner offers 1-click `[อัปเดตขั้นตอนให้ตรง Template]` while preserving checked `step_id` states.

#### F. Tab 5 — Periodic / Cycle Matrix *(Pre-enabled on Partnership Dashboard)*

> **HARD PRIVACY INVARIANT**: ZERO financial, monetary, baht (`฿`), PO amount, sales volume, or rebate percentage columns exist anywhere in this view, its summary strip, its add/edit drawer, or its Print PDF export.

```text
+---------------------------------------------------------------------------------+
| Cycle: [ Q4 2026 ▾ ]  [+ Start Next Quarter]     [Filter: All | Mismatch | รอตรวจ]|
|                                                [Real Name | ● Alias (DIST-XX)]  |
+---------------------------------------------------------------------------------+
| SUMMARY · Q4 2026                                                               |
| 12 Distributors · Matched 8 · Mismatch 2 · รอตรวจ 2 · พร้อมส่ง Head 6            |
| ━━ (Stg 1-2: 2) ━━━ (Stg 3-4: 3) ━━ (Stg 5: 1) ━━━━━━━━ (Stg 6-7: 6)            |
+---------------------------------------------------------------------------------+
| Distributor | Stage (1–7)                     | Recon Check  | Checked   | Note |
|-------------+---------------------------------+--------------+-----------+------|
| DIST-01     | ●●●●●●○ [6. ส่ง Head of Proc. ▾]| ● Matched    | 19 ธ.ค.   | ครบ  |
|             |                                 |              | โดย BA    | [↗]  |
| DIST-02     | ●●●○○○○ [3. กำลังคำนวณ/ตรวจ   ▾]| ● Mismatch   | 20 ธ.ค.   | รอ PO|
|             |                                 |              | โดย คุณ   | ปลาย |
| DIST-03     | ●○○○○○○ [1. รอไฟล์ Excel      ▾]| ○ รอตรวจ     | —         | ตาม  |
|             |                                 |              |           | แล้ว |
+---------------------------------------------------------------------------------+
```

- **7-Stage Inline Stepper**: Each row pairs 7 micro-dots (`5px` filled `#1E3A5F` up to `current_stage_id`, hollow `#CFCAC0` beyond) next to a crisp dropdown for rapid 1-click stage transitions:
  1. `1. รอไฟล์ Excel`
  2. `2. ได้รับไฟล์`
  3. `3. กำลังคำนวณ/ตรวจเงื่อนไข`
  4. `4. ตรวจทานแล้ว`
  5. `5. ส่ง Manager`
  6. `6. ส่ง Head of Procurement`
  7. `7. พร้อมเข้า Partner Meeting`
- **Soft Reconciliation Guardrail**: Advancing an entity to `stage_5`, `stage_6`, or `stage_7` while `reconciliation_status` is `not_checked` or `mismatch` presents a non-blocking confirmation dialog: `"สถานะ Reconciliation ของรายการนี้ยังเป็น {status} — ยืนยันการเปลี่ยนขั้นหรือไม่?"`.
- **Non-Financial Reconciliation Column**: Clicking the pill switches cleanly between `not_checked` (`รอตรวจ` — clears `last_checked_at`/`checked_by`), `matched` (`Matched`), and `mismatch` (`Mismatch` — requires non-empty `variance_note`, auto-focusing the inline note field with helper text `"ระบุเฉพาะสาเหตุเชิงคุณภาพ — ห้ามระบุตัวเลขยอดซื้อหรือจำนวนเงินบาท"`).
- **Summary Distribution Bar**: `6px` flat horizontal segmented bar beneath the summary metrics showing distribution across stages (`#EAE6DE` Early 1–2, `#94A3B8` Working 3–4, `#476A8F` Review 5, `#1E3A5F` Ready for Head/Partner 6–7).
- **1-Click Clone Next Quarter (`[เริ่มรอบไตรมาสถัดไป]`)**: Opens a compact modal with smart quarter suggestion (e.g., `Q4 2026` → `Q1 2027`) confirming: `"คัดลอกรายชื่อ Distributor ทั้ง {n} รายการ พร้อมรหัส Alias ไปรอบใหม่ โดยรีเซ็ตทุกแถวเป็นขั้นที่ 1 (รอไฟล์ Excel), สถานะรอตรวจ และล้างลิงก์ไฟล์รอบเก่า"`.
- **Alias Mask Discipline**: When `Mask Aliases` is ON (globally, on this tab, in Meeting Mode, or via `workspace_settings.default_mask_aliases`), Column 1 renders strictly `font-mono` `alias_code` (`DIST-01`) with zero real-name tooltip leakage; when OFF, renders `display_name` with a muted `alias_code` sub-tag.

#### G. Supporting Workspace Routes (Consistency Contract)

- **Workstreams Index (`/workstreams`)**: Clean editorial 2-column grid of active & maintenance workstreams (with optional `"แสดงที่ Archived"` filter toggle), `[+ สร้าง Workstream ใหม่]` (`admin`/`editor`), and drag-handle reordering.
- **Deliverables Gallery (`/deliverables`)**: Cross-workstream visual proof feed with filter bar (`Workstream`, `Week`, `Type: Screenshot / Before-After / Link`, `Featured Only`), masonry-free aligned `16:10` 3-column grid, and `[+ อัปโหลด / วางภาพ (Ctrl+V)]`.
- **Blockers & Action Items (`/blockers`)**: Two clean stacked editorial tables — (1) **Leadership Follow-up Action Items** (open first, filterable by status/workstream) and (2) **Cross-Workstream Blockers & Issues** sorted by `severity DESC, age DESC`, highlighting `รอใคร` and `ค้างกี่วัน`.
- **Settings & Team (`/settings` — `admin` only)**: Single-column editorial sections (`max-w-[820px]`): Workspace Identity (`workspace_name`, `weekly_meeting_day`, `default_mask_aliases`), Team & Invite Management (role + `viewer_tier` + `default_view` selector, `is_active` toggle with instant revocation, Option A zero-SMTP anti-prefetch invite & password-reset link copy modal), and JSON Metadata Backup Export (`[Export Workspace JSON]`, excluding raw binaries).

---

### 5.4 Client-Side Quick Blur / Redact Canvas Modal & Before/After Lightbox

#### A. Quick Blur / Redact Canvas Modal

Triggered from Deliverables Strip, Deliverables Gallery, or Workstream Overview (`+ อัปโหลด / วางภาพ`). Also listens for `Ctrl+V` / `Cmd+V` while open (and via a clear paste prompt) so users can paste straight from **Windows Snipping Tool (`Win+Shift+S`)**.

```text
+-------------------------------------------------------------------------------------+
| อัปโหลดภาพผลงาน & เบลอข้อมูลสำคัญ (Quick Redact)                                [ × ] |
| Type: [● Screenshot เดี่ยว | Before / After (2 ภาพ) | ลิงก์ภายนอก]                    |
+-----------------------------------------------------------------+-------------------+
| [Tool: ▦ Blur Box (เบลอ) | ■ Solid Mask]  [↶ Undo] [Reset]      | METADATA          |
|                                         [Hold: เทียบก่อนเบลอ]   | Workstream        |
| ┌─────────────────────────────────────────────────────────────┐ | [Procurement   ▾] |
| │                                                             │ |                   |
| │   (HTML5 Canvas Interactive Stage — Checkerboard #F2F0EB)   │ | ชื่อชิ้นงาน (Title)|
| │                                                             │ | [Vendor Dim Page] |
| │        ┌ - - - - - - - ┐  ← Drawn Blur Rect (dashed #1E3A5F)│ |                   |
| │        │ ▒▒▒▒▒▒▒▒▒▒▒▒▒ │    Drag to draw · Click to delete  │ | คำอธิบายสั้น (Caption)|
| │        └ - - - - - - - ┘                                    │ | [แยก Dim ลดชื่อซ้ำ]|
| │                                                             │ |                   |
| │   Drop image, Browse, or press Ctrl+V from Snipping Tool    │ | สัปดาห์ (Week Key)|
| └─────────────────────────────────────────────────────────────┘ | [2026-W51      ▾] |
|                                                                 |                   |
| [✓ Shield] ประมวลผลบนเบราว์เซอร์ — ภาพต้นฉบับไม่ถูกส่งขึ้นเซิร์ฟเวอร์   | การมองเห็น        |
| WebP (max 1920px): ต้นฉบับ 1.84 MB → พร้อมอัปโหลด ~215 KB (-88%) | [● Leadership]    |
|                                                                 | [○ Team Internal] |
|                                                                 |                   |
|                                                                 | [x] แนะนำบนหน้าสรุป|
|                                                                 |    (is_featured)  |
+-----------------------------------------------------------------+-------------------+
| [ยกเลิก]                                       [บันทึกและอัปโหลดภาพที่เบลอแล้ว]       |
+-------------------------------------------------------------------------------------+
```

- **Canvas Interaction Mechanics**:
  1. **Intake**: Drag-and-drop, file input (`PNG / JPG / WebP`), or `Ctrl+V` clipboard paste. In `Before / After` mode, a compact dual-slot switcher sits above the canvas (`[1. ภาพก่อนแก้ (Before) ✓] [2. ภาพหลังแก้ (After) · รอวางภาพ]`) so **both** images pass through the exact same client-side redaction pipeline before upload.
  2. **Redaction Tools**:
     - **Blur Box (Default)**: Renders true irreversible downscale-upscale pixelation/box blur (`18px` block kernel) directly onto the canvas pixels inside each rectangle — never reversible CSS blur overlays.
     - **Solid Mask**: Fills each rectangle with opaque matte charcoal (`#171717`) or neutral paper (`#E6E3DC`) selectable via swatch.
  3. **Precision Editing**: Pointer drag creates a box; clicking an existing box highlights it with `1px dashed #1E3A5F` + corner delete button (`×`) or `Delete`/`Backspace`; `Ctrl+Z` pops the redaction stack (`Undo`); `[Reset]` clears all boxes.
  4. **Before/After Redaction Preview**: Press-and-hold `[เทียบก่อนเบลอ]` temporarily hides mask overlays locally on canvas so the editor can verify no sensitive baht amount or vendor name was missed.
  5. **Client-Side WebP Compression Indicator**: Before upload, an offscreen `<canvas>` scales dimensions proportionally to `maxWidth = 1920px`, bakes all redaction rectangles permanently into raster pixels, and estimates WebP (`quality = 0.82`) output size (`~150–300 KB`). Displays original vs. compressed size + percentage saved in `tabular-nums`.
  6. **Upload Invariant**: ONLY the flattened redacted WebP Blob is transmitted to Supabase Private Storage bucket `deliverables` at object path `{workstream_id}/{uuid}.webp` (matching `deliverables.image_path` / `before_image_path` format). Unredacted pixels are garbage-collected in browser memory and NEVER leave the client.

#### B. Interactive Before / After Lightbox Viewer

```text
+-------------------------------------------------------------------------------------+
| Procurement Dashboard · 2026-W51 · PO Overview Redesign          [Fit | 100%]  [ × ]|
+-------------------------------------------------------------------------------------+
|                                                                                     |
|   ┌───────────────────────────────────────┃─────────────────────────────────────┐   |
|   │ [BEFORE]                              ┃                             [AFTER] │   |
|   │                                       ┃                                     │   |
|   │       Old Cluttered View              ┃         Cleaned Star-Schema View    │   |
|   │                                      (◄┃►)  ← Draggable 36px #1E3A5F Handle │   |
|   │                                       ┃                                     │   |
|   └───────────────────────────────────────┃─────────────────────────────────────┘   |
|                                                                                     |
|   คำอธิบาย: จัดกลุ่ม Vendor ภาษาไทยใหม่ ลดรายการซ้ำจาก 48 เหลือ 14 รายการ              |
|   ลากเส้นแบ่งซ้าย-ขวา หรือกดปุ่ม ← / → เพื่อเปรียบเทียบ  ·  [เปิด Power BI ↗]           |
+-------------------------------------------------------------------------------------+
```

- **Backdrop**: Matte dark neutral scrim (`rgba(23, 23, 23, 0.78)`), no neon glow. Framed `#FFFFFF` lightbox shell (`max-w-[1160px]`, `rounded-[10px]`, `--shadow-modal`).
- **Slider Mechanics**: `2px solid #FFFFFF` vertical split line with a `1px` outer neutral outline for visibility over white dashboards, centered `36px` `#1E3A5F` circular handle (`MoveHorizontal` 16px `#FFFFFF`).
- **Accessibility**: Slider handle carries `role="slider"`, `aria-label="เปรียบเทียบภาพก่อนและหลัง"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={percent}`; supports mouse drag, touch drag, and keyboard `← / →` (5% steps), `Home` (0%), `End` (100%), and `Esc` to close.
- **Corner Labels**: `BEFORE` and `AFTER` rendered in compact `font-mono text-[11px] uppercase` charcoal pills (`rgba(23,23,23,0.75)` `#FFFFFF` text) pinned `12px` inset from top-left and top-right corners.

---

### 5.5 Print-to-PDF Weekly Executive Brief (`/weekly/[weekKey]/print`)

Dedicated zero-cost, razor-sharp vector Thai/English PDF export route invoked via `window.print()`.

#### A. Route Contract & Privacy Safeguards
- URL: `/weekly/[weekKey]/print?view=executive|operational&maskAliases=true|false`
- **Hard Privacy Filter**: The print route ALWAYS excludes `team_internal` records and `snapshot_internal_notes` (even when printed by an `admin`/`editor`), guaranteeing that a PDF forwarded into Microsoft Teams or email never leaks internal team notes. Additionally, when `maskAliases=true`, the server **omits `display_name` entirely from the rendered Print HTML** so real distributor names cannot be extracted or copied from the PDF text layer.
- **On-Screen Preview Toolbar (`.no-print`)**: Sticky `#F2F0EB` utility bar at top of browser preview allowing 1-click toggling of `Executive Brief | Operational Brief`, `Mask Aliases: ON | OFF`, `[← กลับหน้าสรุป]`, and primary `[บันทึกเป็น PDF / พิมพ์ (Ctrl+P)]`. Hidden completely in `@media print`.

#### B. Exact `@media print` CSS Architecture

```css
@page {
  size: A4 landscape;       /* 297mm × 210mm → usable canvas 269mm × 186mm */
  margin: 12mm 14mm;
}

@media print {
  html, body {
    background: #FFFFFF !important; /* Never waste ink printing #F8F7F4 full-page fill */
    color: #171717 !important;
    font-size: 9.5pt;
    line-height: 1.48;              /* Preserves Thai upper vowels & tone marks in PDF */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;      /* Keeps status pills, health dots, thin bars crisp */
  }

  .no-print { display: none !important; }
  .print-page-break { break-before: page; page-break-before: always; }
  .print-avoid-break { break-inside: avoid; page-break-inside: avoid; }

  table { border-collapse: collapse; width: 100%; }
  thead { display: table-header-group; } /* Repeats column headers cleanly across pages */
  tr, .print-card { break-inside: avoid; }

  /* Crisp monochrome-friendly hairline fallbacks */
  .print-card { border: 0.75pt solid #CFCAC0; background: #FFFFFF; border-radius: 4pt; }
}
```

#### C. Multi-Page A4 Landscape Deck Architecture

```text
=========================== PAGE 1: EXECUTIVE SUMMARY (A4 LANDSCAPE) ===========================
+----------------------------------------------------------------------------------------------+
| CADENCE · WEEKLY EXECUTIVE BRIEF         2026-W51 (14–20 ธ.ค. 2026) · Published              |
| View: Executive Brief                    Aliases: Masked (DIST-XX)    Printed: 21 ธ.ค. 2026  |
+==============================================================================================+
| FOLLOW-UP OPEN (1): [ ] Head of Procurement — ยืนยันกรอบส่ง Partner Meeting Q4 (Partnership)  |
+----------------------------------------------------------------------------------------------+
| ┃ WEEKLY HEADLINE                                                                            |
| ┃ "Procurement ขึ้น Vendor Dim Table เสร็จตามแผน; Partnership ตรวจ Matched 8/12 เหลือ 2 ราย"   |
+----------------------------------------------------------------------------------------------+
| WORKSTREAMS HEALTH (4)                                                                       |
| +--------------------+ +--------------------+ +--------------------+ +---------------------+ |
| | Procurement    ●OK | | Partnership   ●RSK | | IT Asset       ●OK | | Sub-contract   ●RSK | |
| | Star Schema · 75%  | | Q4 Cycle · 8/12    | | 10Y Archive · 100% | | Active Dev · 40%    | |
| | Clean W51: ✓ Done  | | Mismatch 2 · Head 6| | Maintenance        | | Blocker: 1 (6 วัน)  | |
| +--------------------+ +--------------------+ +--------------------+ +---------------------+ |
+----------------------------------------------------------------------------------------------+
| COMPLETED THIS WEEK (5)       | CARRY-OVER & IN PROGRESS (3)   | BLOCKERS & RISKS (2)        |
| ✓ แยก Vendor Dim Table        | • หน้า PO Summary     [ค้าง 2W]| ! รอ IT เปิดสิทธิ์ DB       |
| ✓ คลีนชื่อ Vendor ไทย W51     | • ตรวจ DIST-04        [ค้าง 1W]|   รอ: IT · ค้าง 6 วัน        |
| ✓ ปิด Summary Phase 1         | • Mapping ผรม. ชุดที่ 2         | ! PO ปลายเดือนไม่เข้า (DIST) |
+-------------------------------+--------------------------------+-----------------------------+
| Confidential — Internal Leadership Brief                                              Page 1 |
+----------------------------------------------------------------------------------------------+

======================= PAGE 2: VISUAL DELIVERABLES (.print-page-break) ========================
+----------------------------------------------------------------------------------------------+
| VISUAL DELIVERABLES · 2026-W51                                     (Featured Proof Gallery)  |
+----------------------------------------------------------------------------------------------+
| +-------------------------------------------+  +-------------------------------------------+ |
| | [ Redacted Screenshot — 16:10 Crisp Fit ] |  | [ BEFORE ]          | [ AFTER ]           | |
| |                                           |  | (Auto side-by-side in Print PDF — no      | |
| |                                           |  |  interactive slider in static PDF!)       | |
| | Vendor Dim Schema · Procurement           |  | PO Overview Redesign · Procurement        | |
| | แยก Dimension Table ลดชื่อ Vendor ไทยซ้ำ   |  | ปรับโครงสร้างตารางและรวมชื่อซ้ำ 48 → 14 ราย  | |
| +-------------------------------------------+  +-------------------------------------------+ |
+----------------------------------------------------------------------------------------------+

=========== PAGE 3+: OPERATIONAL APPENDIX (Rendered ONLY when view=operational) ================
- Full 3-column Weekly Diff (all completed / carry-over / blockers without truncation)
- Procurement Weekly Routine Checklist (W51 steps + 12-week strip + anomaly notes)
- Partnership 7-Stage Cycle Matrix (respects maskAliases=true|false; ZERO financial columns)
- Complete Open Action Items & Meeting Decisions Log
```

#### D. Print View & Alias Variant Matrix

| Print Variant | Page 1 (Summary & Health) | Page 2 (Visuals) | Page 3+ (Operational Appendix) | Partnership Names |
|---|---|---|---|---|
| `view=executive&maskAliases=true` *(Default safe forward)* | Yes (Condensed highlights) | Featured deliverables (from `featured_deliverable_ids`, 2-up, Before/After side-by-side) | Omitted (keeps deck to crisp 1–2 pages) | `DIST-01`..`DIST-12` |
| `view=executive&maskAliases=false` | Yes | Featured deliverables (from `featured_deliverable_ids`) | Omitted | Real `display_name` |
| `view=operational&maskAliases=true` | Yes | Featured + weekly deliverables | Full Diff + Procurement Routine + Partnership Matrix (Masked) | `DIST-01`..`DIST-12` |
| `view=operational&maskAliases=false` | Yes | Featured + weekly deliverables | Full Diff + Procurement Routine + Partnership Matrix (Real) | Real `display_name` |

---

## 6. QA & Implementation Verification Checklist

Use this checklist during Phase 2 implementation and review to guarantee zero drift from the Editorial Design System:

- [ ] **Anti-AI Audit**: Zero purple/neon gradients, zero glassmorphic cards/navbars, zero emoji in UI chrome/headings/PDFs, zero decorative sparklines or vanity pie charts.
- [ ] **Token Fidelity**: Canvas `#F8F7F4`, surface `#FFFFFF`, subtle `#F2F0EB`, structural `1px solid #E6E3DC`, primary accent `#1E3A5F`, and strict botanical/ochre/brick semantic tokens.
- [ ] **WCAG Contrast**: Body/caption text never uses `#8A847C` (uses `#6B655E` 5.3:1 or `#57534E` 7.0:1); Meeting Mode deepens secondary ink to `#44403C`.
- [ ] **Thai Typography**: `IBM Plex Sans Thai` + `IBM Plex Sans` + `IBM Plex Mono` loaded; `line-height >= 1.35` on headings and `>= 1.45` on pills/tables; zero positive `letter-spacing` on Thai text; `tabular-nums` on all metrics/dates/ages.
- [ ] **Canonical Enum Alignment**: UI renders all canonical statuses cleanly (`tasks.status` includes `backlog` separated from active week; `reconciliation_status` is strictly `not_checked | matched | mismatch`; `routine_runs.status` handles `completed_with_issues` escalation).
- [ ] **Zero Financial Fields**: Partnership Cycle Matrix, cards, Weekly Diff, and Print PDF contain zero baht/monetary/amount columns.
- [ ] **Meeting Mode Safety**: Unmounts `team_internal` items and `snapshot_internal_notes` completely (even when previewing a `draft` snapshot as `admin`/`editor`), collapses rail, strips edit/admin controls, supports 1-click Mask Aliases (no real-name hover leak), bumps typography, and handles `← / → / A / V / Esc`.
- [ ] **Client-Side Redaction**: Drop/paste (`Ctrl+V`) → HTML5 Canvas Blur/Solid rects → Undo/Reset/Hold-Preview → WebP `<= 1920px` size preview → only redacted Blob uploaded to Private Storage; interactive Before/After drag slider in Lightbox (auto side-by-side in Print PDF).
- [ ] **Print PDF**: Exact A4 Landscape `@page`, white print background, `thead` repetition, `break-inside: avoid` on cards/rows, always strips `team_internal`, honors `view` and `maskAliases` query params.
- [ ] **Locked User Decisions Enforced Cleanly**: Auth uses **Option A ONLY** (Email + Password + optional TOTP 2FA + Admin anti-prefetch Teams/LINE invite/reset link copy — zero custom SMTP, zero Magic Link / Email OTP); Viewer `/weekly` landing uses **Option A ONLY** (Latest Published snapshot by default + 1-click `Live · สัปดาห์นี้` tab with cold-start Live fallback).
