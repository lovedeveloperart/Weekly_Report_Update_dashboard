'use client';

import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, X } from 'lucide-react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';

const pad = (n: number) => String(n).padStart(2, '0');
const isTyping = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;

/** Floating presenter dock (§5.2): section stepper (←/→, PageUp/PageDown), mask toggle, exit. */
export function MeetingModeDock({
  sectionIndex,
  sectionCount,
  onPrev,
  onNext,
}: {
  sectionIndex: number;
  sectionCount: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const { maskAliases, toggleMaskAliases, setMeetingMode } = useMeetingMode();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        onNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        onPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext, onPrev]);

  const btn = 'grid size-10 place-items-center rounded-[6px] text-ink-secondary hover:bg-row-hover hover:text-ink-primary';
  return (
    <div
      role="toolbar"
      aria-label="ควบคุมการนำเสนอ"
      className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-1 rounded-[10px] border border-border-default bg-surface p-1 shadow-[var(--shadow-dock)]"
    >
      <button type="button" className={btn} onClick={onPrev} aria-label="ส่วนก่อนหน้า">
        <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <span className="px-1 font-mono text-[13px] tabular-nums text-ink-primary">
        {pad(sectionIndex + 1)} / {pad(sectionCount)}
      </span>
      <button type="button" className={btn} onClick={onNext} aria-label="ส่วนถัดไป">
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <span className="mx-1 h-6 w-px bg-border-default" aria-hidden="true" />
      <button
        type="button"
        onClick={toggleMaskAliases}
        aria-pressed={maskAliases}
        className={`inline-flex h-10 items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-medium ${maskAliases ? 'bg-accent text-white' : 'text-ink-secondary hover:bg-row-hover'}`}
      >
        {maskAliases ? <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={15} strokeWidth={1.5} aria-hidden="true" />}
        Mask: {maskAliases ? 'ON' : 'OFF'}
      </button>
      <button type="button" className={btn} onClick={() => setMeetingMode(false)} aria-label="ออกจาก Meeting Mode (Esc)">
        <X size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
