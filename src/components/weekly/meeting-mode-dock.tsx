'use client';

import { ChevronLeft, ChevronRight, Eye, EyeOff, Presentation, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { MICROCOPY } from '@/lib/domain/glossary';

const anchors = () => Array.from(document.querySelectorAll<HTMLElement>('[data-meeting-section]'));
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Floating presentation controls plus the M / A / V / Esc / arrow keyboard contract. */
export function MeetingModeDock() {
  const { meetingMode, setMeetingMode, maskAliases, toggleMaskAliases, viewMode, setViewMode } = useMeetingMode();
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);

  const step = useCallback((delta: number) => {
    const list = anchors();
    setCount(list.length);
    setIndex((current) => {
      const next = Math.min(Math.max(current + delta, 0), Math.max(list.length - 1, 0));
      list.forEach((el, i) => el.toggleAttribute('data-active-section', i === next));
      list[next]?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      return next;
    });
  }, []);

  useEffect(() => {
    if (!meetingMode) {
      anchors().forEach((el) => el.removeAttribute('data-active-section'));
      return;
    }
    setIndex(0);
    setCount(anchors().length);
  }, [meetingMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      // An open dialog or lightbox owns the keyboard, so Esc closes it first.
      if (document.querySelector('[data-modal]')) return;
      const key = e.key.toLowerCase();
      if (!meetingMode) {
        if (key === 'm') setMeetingMode(true);
        return;
      }
      if (key === 'escape' || key === 'm') setMeetingMode(false);
      else if (key === 'a') toggleMaskAliases();
      else if (key === 'v') setViewMode(viewMode === 'executive' ? 'operational' : 'executive');
      else if (!e.shiftKey && (key === 'arrowright' || key === 'pagedown')) {
        e.preventDefault();
        step(1);
      } else if (!e.shiftKey && (key === 'arrowleft' || key === 'pageup')) {
        e.preventDefault();
        step(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [meetingMode, viewMode, setMeetingMode, toggleMaskAliases, setViewMode, step]);

  if (!meetingMode) return null;
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="motion-dock no-print fixed bottom-5 right-5 z-40 flex items-center gap-1.5 rounded-full border border-border-default bg-surface px-2.5 py-2 shadow-[var(--shadow-dock)]">
      {count > 0 ? (
        <div className="flex items-center gap-1 pr-1">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => step(-1)}
            disabled={index === 0}
            aria-label="ส่วนก่อนหน้า"
          >
            <ChevronLeft size={16} strokeWidth={1.7} aria-hidden />
          </button>
          <span className="min-w-[52px] text-center font-mono text-[12px] font-medium tabular-nums text-ink-secondary">
            {pad(index + 1)} / {pad(count)}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => step(1)}
            disabled={index >= count - 1}
            aria-label="ส่วนถัดไป"
          >
            <ChevronRight size={16} strokeWidth={1.7} aria-hidden />
          </button>
        </div>
      ) : (
        <Presentation size={16} strokeWidth={1.6} aria-hidden className="mx-1.5 text-accent" />
      )}
      <span aria-hidden className="h-5 w-px bg-border-subtle" />
      <button
        type="button"
        className={`btn btn-sm btn-pill ${maskAliases ? 'btn-primary' : ''}`}
        onClick={toggleMaskAliases}
        aria-pressed={maskAliases}
        title="คีย์ลัด A"
      >
        {maskAliases ? <EyeOff size={14} strokeWidth={1.6} aria-hidden /> : <Eye size={14} strokeWidth={1.6} aria-hidden />}
        <span>Mask: {maskAliases ? 'ON' : 'OFF'}</span>
      </button>
      <button type="button" className="btn btn-sm btn-pill btn-subtle" onClick={() => setMeetingMode(false)} title="คีย์ลัด Esc">
        <X size={14} strokeWidth={1.7} aria-hidden />
        <span>{MICROCOPY.exitMeetingMode}</span>
      </button>
    </div>
  );
}
