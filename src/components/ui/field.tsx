import type { ReactNode } from 'react';
import { cx } from './tone';

export const inputClass =
  'h-9 w-full rounded-[6px] border border-border-default bg-surface px-3 text-[13.5px] leading-[1.45] text-ink-primary placeholder:text-ink-muted hover:border-border-strong focus:border-accent focus:outline-none disabled:bg-subtle';
/** Toolbar-sized select / input that keeps its natural width. */
export const compactInputClass =
  'h-8 rounded-[6px] border border-border-default bg-surface px-2.5 text-[13px] leading-[1.45] text-ink-primary hover:border-border-strong focus:border-accent focus:outline-none';
export const textareaClass =
  'w-full rounded-[6px] border border-border-default bg-surface px-3 py-2 text-[13.5px] leading-[1.65] text-ink-primary placeholder:text-ink-muted hover:border-border-strong focus:border-accent focus:outline-none';

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium leading-[1.45] text-ink-secondary">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[12px] leading-[1.45] text-ink-tertiary">{hint}</p> : null}
    </div>
  );
}

export function ErrorBanner({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-[6px] border border-crit-border border-l-[3px] border-l-[var(--status-crit-ink)] bg-crit-bg px-3 py-2 text-[13px] leading-[1.5] text-crit-ink">
      {children}
    </p>
  );
}

/** Two-to-four option pill switch (e.g. Executive | Operational, visibility). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[6px] bg-inset p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-[5px] px-2.5 py-1 text-[12.5px] leading-[1.45] transition-colors duration-[120ms]',
            value === o.value ? 'bg-surface font-medium text-accent shadow-[0_0_0_1px_var(--border-default)]' : 'text-ink-secondary hover:text-ink-primary',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
