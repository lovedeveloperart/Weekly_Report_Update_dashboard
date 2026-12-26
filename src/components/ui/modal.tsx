'use client';

import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus();
    };
  }, []);

  return (
    <div
      data-modal
      className="motion-scrim fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[rgba(24,24,22,0.42)] p-4 sm:p-6"
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`motion-modal flex max-h-[calc(100vh-3rem)] w-full flex-col overflow-hidden rounded-[12px] border border-border-default bg-surface shadow-[var(--shadow-modal)] outline-none ${wide ? 'max-w-[960px]' : 'max-w-[540px]'}`}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
          <h2 className="section-title min-w-0 truncate py-[1px]">{title}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
          >
            <X size={16} strokeWidth={1.75} aria-hidden />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
