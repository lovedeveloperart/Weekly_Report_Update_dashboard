'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx } from './tone';

/** Framed modal on a static matte scrim (no backdrop blur). Esc and the scrim close it. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  width = 'max-w-[520px]',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-label="ปิด" onClick={onClose} className="absolute inset-0 bg-[rgba(23,23,23,0.45)]" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('relative flex max-h-[92dvh] w-full flex-col rounded-[10px] border border-border-default bg-surface shadow-[var(--shadow-modal)] focus:outline-none', width)}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3">
          <h2 className="text-[15px] font-semibold leading-[1.4] text-ink-primary">{title}</h2>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-[6px] text-ink-secondary hover:bg-row-hover">
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="sr-only">ปิด</span>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <footer className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3">{footer}</footer> : null}
      </div>
    </div>
  );
}
