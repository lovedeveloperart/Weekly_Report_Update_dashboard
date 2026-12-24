'use client';

import { ShieldCheck } from 'lucide-react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';

export function MeetingModeBar({ weekLabel, isDraft }: { weekLabel: string; isDraft: boolean }) {
  const { meetingMode } = useMeetingMode();
  if (!meetingMode) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-2">
      <p className="font-mono text-[14px] tabular-nums">{weekLabel}</p>
      <p className="inline-flex items-center gap-1.5 rounded-[4px] border border-ok-border bg-ok-bg px-2 py-[3px] text-[12px] leading-[1.45] text-ok-ink">
        <ShieldCheck size={13} strokeWidth={1.5} aria-hidden />
        {isDraft ? 'Draft Preview · ซ่อน Internal แล้ว' : 'Meeting Safe · ซ่อน Internal แล้ว'}
      </p>
    </div>
  );
}
