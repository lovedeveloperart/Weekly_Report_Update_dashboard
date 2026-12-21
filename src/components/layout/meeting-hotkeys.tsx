'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useMeetingMode } from './meeting-mode-context';

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);

/**
 * Global presentation shortcuts (§5.2): M enter/exit, and while presenting A = alias mask, V = view,
 * Esc = exit (an open dialog/lightbox closes first). Ignored while typing.
 */
export function MeetingHotkeys() {
  const { meetingMode, setMeetingMode, toggleMaskAliases, viewMode, setViewMode } = useMeetingMode();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        setMeetingMode(!meetingMode);
      } else if (!meetingMode) {
        return;
      } else if (key === 'a') {
        e.preventDefault();
        toggleMaskAliases();
      } else if (key === 'v') {
        e.preventDefault();
        setViewMode(viewMode === 'executive' ? 'operational' : 'executive');
      } else if (key === 'escape' && !document.querySelector('[role="dialog"]')) {
        setMeetingMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [meetingMode, setMeetingMode, toggleMaskAliases, viewMode, setViewMode]);
  return null;
}

/**
 * Applies the server-side veil when Meeting Mode flips. Entering does a full reload: a soft refresh
 * would leave the original page's RSC <script> payload (with internal data) in the document.
 * Leaving only needs a refresh to bring internal items back.
 */
export function MeetingModeServerSync() {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (meetingMode) window.location.reload();
    else router.refresh();
  }, [meetingMode, router]);
  return null;
}
