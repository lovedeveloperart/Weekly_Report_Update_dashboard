# Gemini's lane: UI

Follow `AGENTS.md` in this folder. It holds the lanes, git flow, data rules and the definition of done. If it is not already in your context, read it before editing anything.

## Building UI

- Reuse `src/components/ui` (card, modal, status pill, empty state) before creating a component.
- Take colours from the tokens in `src/app/globals.css`, such as `bg-surface`, `text-ink-secondary` and `text-crit-ink`. Flat surfaces only: the design has no gradients, blur or glow.
- Call Server Actions through `useAction()` in `src/lib/client/use-action.ts` and show its `error` with `ActionError`. Its messages are already safe and in Thai.
- Components receive data as props from the page. If a prop is missing, send Claude a REQUEST.
- Read `useMeetingMode()` and leave internal elements unrendered when `meetingMode` is on.
- Thai text needs line-height of at least 1.35 on headings and 1.45 on tables and pills, with no added letter-spacing, so vowels and tone marks are not clipped.

## Checking your work

1. Add or update the unit test for the component you changed.
2. Run the "Done means" commands.
3. If `.env.local` points to a **local** Supabase, open the page in the browser at 1440px and 1024px, with Meeting Mode off and on, and look for clipped Thai text and leaked internal items. Otherwise report "browser check not done".

Leave `supabase db reset`, `npm run test:e2e` and merging to Claude: both agents share one local database, and a reset wipes it under the other.
