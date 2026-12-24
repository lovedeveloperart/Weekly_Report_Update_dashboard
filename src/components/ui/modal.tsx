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
    <div data-modal className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[rgba(23,23,23,0.45)] p-4">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`max-h-full w-full overflow-y-auto rounded-[10px] bg-surface shadow-[var(--shadow-modal)] ${wide ? 'max-w-[960px]' : 'max-w-[520px]'}`}
      >
        <header className="card-head">
          <h2 className="section-title">{title}</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={14} strokeWidth={1.5} aria-hidden />
          </button>
        </header>
        <div className="card-body">{children}</div>
      </div>
    </div>
  );
}
