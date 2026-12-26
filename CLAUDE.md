@AGENTS.md

# Claude's lane: data, security, integration

## Database

- Pushed migrations are frozen. Every change is a new file in `supabase/migrations`.
- A new table needs all three in the same migration: `ENABLE ROW LEVEL SECURITY`, policies, and explicit `GRANT`s to `authenticated` and `service_role`. New Supabase projects grant nothing by default.
- A policy or RPC that does not go through `current_user_role()` must call `mfa_satisfied()` itself, or a password-only session gets past 2FA.
- Inside a storage policy subquery write `objects.name`. A bare `name` binds to the inner table, which once blocked every upload.
- Write the failing pgTAP test in `supabase/tests` before the migration. After a schema change, update `src/types`.
- Explain SQL to the user piece by piece in simple Thai. Nobody else reviews it.

## Server Actions

Go through `runAction` in `src/lib/actions/run.ts`. Wrap writes in `written()`, because RLS turns a forbidden update into zero rows with no error. Use `onlySent()` on partial updates so Zod defaults do not overwrite saved values.

## Extra checks

- Database change: `npx supabase db reset`, then `npm run test:db` (needs Docker).
- Change to auth, publishing, privacy, upload or print: also `npm run build`, then `npm run test:e2e` on a freshly reset database.

## Merging a Gemini branch

1. List the changed files and confirm all are in Gemini's lane.
2. Read the diff for the data rules in `AGENTS.md`, above all Meeting Mode, print and alias mask.
3. Merge into the integration branch, then run the "Done means" commands plus `npm run test:e2e`.
4. Update `docs/STATUS.md`.
