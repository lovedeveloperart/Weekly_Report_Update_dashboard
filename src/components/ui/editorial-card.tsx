import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { cx } from './tone';

/**
 * Flat white card with 1px structural border (§3.2). `internal` marks team_internal content for
 * admin/editor with a dashed slate stripe and an explicit badge; callers must not render internal
 * cards at all in Meeting Mode, for viewers or in print.
 */
export function EditorialCard({
  title,
  eyebrow,
  actions,
  internal = false,
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  internal?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cx(
        'rounded-[8px] border bg-surface',
        internal ? 'border-internal-border border-l-2 border-l-[var(--internal-stripe)] border-dashed bg-internal-bg' : 'border-border-default',
        className,
      )}
    >
      {title || eyebrow || actions || internal ? (
        <header className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-3">
          <div className="min-w-0">
            {eyebrow ? <p className="eyebrow-en">{eyebrow}</p> : null}
            {title ? <h2 className="text-[15px] font-semibold leading-[1.4] text-ink-primary">{title}</h2> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            {internal ? (
              <span className="inline-flex items-center gap-1 rounded-[4px] border border-internal-border bg-surface px-1.5 py-[2px] text-[11px] font-medium leading-[1.45] text-internal-ink">
                <Lock size={12} strokeWidth={1.5} aria-hidden="true" />
                Internal
              </span>
            ) : null}
          </div>
        </header>
      ) : null}
      <div className={cx('px-5 py-4', bodyClassName)}>{children}</div>
    </section>
  );
}
