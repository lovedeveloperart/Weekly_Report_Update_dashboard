import type { ReactNode } from 'react';

/** Centered invite-only auth card (editorial-design-system.md §4.2). No sign-up, no magic link. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[400px] rounded-[8px] border border-border-default bg-surface p-8">
        <p className="text-[20px] font-semibold leading-[1.35] text-ink-primary">Cadence</p>
        <p className="mb-6 text-[13px] leading-[1.45] text-ink-tertiary">ระบบติดตามงานรายสัปดาห์ (Invite-Only)</p>
        {children}
      </div>
    </main>
  );
}

/** @deprecated use inputClass from '@/components/ui/field' */
export const inputClass =
  'h-9 w-full rounded-[6px] border border-border-default bg-surface px-3 text-[14px] leading-[1.45] text-ink-primary placeholder:text-ink-muted hover:border-border-strong focus:border-accent focus:outline-none';
export const primaryButtonClass =
  'inline-flex h-9 w-full items-center justify-center rounded-[6px] bg-accent px-4 text-[14px] font-medium leading-[1.45] text-white transition-colors duration-[120ms] hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60';

export function FieldError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-[6px] border border-crit-border border-l-[3px] border-l-[var(--status-crit-ink)] bg-crit-bg px-3 py-2 text-[13px] leading-[1.5] text-crit-ink">
      {children}
    </p>
  );
}
