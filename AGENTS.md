# Cadence: shared rules for every agent

Weekly work tracker for a small data team. Next.js 15, Supabase, Tailwind v4.
Two agents work in parallel: **Claude** (data, security, integration) and **Gemini** in Antigravity (UI).

Talk to the user in Thai, keeping technical terms in English. App UI is Thai + English, with plain text or `lucide-react` icons in place of emoji.

## Read first

- `docs/STATUS.md`: what is done, open tasks and who owns each. The app is already built (Tasks 1-16), so work from this list.
- `HANDOFF.md` section 2: product decisions the user has locked. Its sections 4-6 are historical.
- `docs/deployment-runbook.md`: when touching deploy, Supabase settings or local setup.
- `docs/superpowers/specs/2026-12-21-editorial-design-system.md`: when changing how anything looks.

## Lanes

Each file has one owner. Edit only files in your lane.

| Owner | Files |
|---|---|
| Gemini | `src/components/{blockers,comments,cycles,deliverables,layout,routines,ui,weekly,workstreams}/*.tsx`, `src/app/globals.css` |
| Claude | Everything else, including `.ts` logic files inside `src/components`, `src/components/auth`, `src/components/settings`, `src/app`, `src/lib`, `supabase`, configs, `package.json` and docs |

A unit test in `tests/unit` belongs to whoever owns the file it tests. `tests/e2e`, `tests/integration` and `supabase/tests` are Claude's.

**When you need a change in the other lane**, finish what you can, then end your report with a request the user can paste to the other agent:

```
REQUEST -> <Claude|Gemini>
Need: <function, prop or column, with its exact TypeScript signature>
Why: <the task it unblocks>
Branch: <your branch>
```

For a feature that crosses lanes, Claude first commits the types and Server Action signatures. Both agents then build against them at the same time.

## Git

- Integration branch: `claude/relaxed-rubin-j21nm7`. Start every task by fetching and branching from its latest commit.
- One task per branch: `claude/<topic>` or `gemini/<topic>`. If your session is assigned a branch, use that one.
- Two agents on one computer need two folders, because a checkout in one changes the files under the other:
  `git worktree add ../cadence-gemini -b gemini/<topic> origin/claude/relaxed-rubin-j21nm7`, then `npm ci` there.
- Commit and push your own branch. Claude reviews and merges it into the integration branch when the user asks. Merging to `main` is the user's call.
- `claude/great-planck-t8qu5v` is a separate build of the same app. Keep it unmerged.

## Rules that protect data

- **This repository is public.** Commit only sample data. Real vendor names, company data and keys stay out of code, tests, docs and screenshots.
- **No money anywhere**: no baht amounts, PO values, rebate percentages or currency fields in schema, UI, seed or PDF.
- **Internal stays internal**: `team_internal` records and snapshot internal notes must be absent from the DOM in Meeting Mode and in print. Hiding them with CSS leaks them.
- **Alias mask**: with the mask on, the real distributor name must be absent from the HTML, including `title`, `alt` and `aria-label`.
- **The database decides access.** UI only hides controls. Read the current user's data through RLS, and keep the service-role client on the server.
- **Ask the user first** before deleting data, changing a cloud project, deploying, or adding a dependency.

## Done means

Run each of these and report the real result, including failures:

```
npm run lint
npm run typecheck
npm test
npm run build
```

Finish with a short Thai report: what changed, test results, what was not checked, and any REQUEST.
