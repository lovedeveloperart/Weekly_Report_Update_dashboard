import type { ReactNode } from 'react';

/** Sticky 56px contextual top bar (§4.1): page title on the left, route controls on the right. */
export function PageHeader({ title, subtitle, controls }: { title: string; subtitle?: string; controls?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border-default bg-surface">
      <div className="mx-auto flex min-h-[var(--topbar-height)] max-w-[var(--content-max)] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-2 lg:px-8">
        <div className="min-w-0">
          <h1 className="truncate py-[2px] text-[18px] font-semibold leading-[1.35] text-ink-primary">{title}</h1>
          {subtitle ? <p className="truncate py-[2px] text-[12px] leading-[1.45] text-ink-tertiary">{subtitle}</p> : null}
        </div>
        {controls ? <div className="flex flex-wrap items-center gap-2">{controls}</div> : null}
      </div>
    </header>
  );
}

/** Standard page body width and vertical rhythm. */
export function PageBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex max-w-[var(--content-max)] flex-col gap-6 px-6 py-6 lg:px-8">{children}</div>;
}
