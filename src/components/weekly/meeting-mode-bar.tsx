'use client';

import { ShieldCheck } from 'lucide-react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';

export function MeetingModeBar({ weekLabel, isDraft }: { weekLabel: string; isDraft: boolean }) {
  const { meetingMode } = useMeetingMode();
  if (!meetingMode) return null;

  return (
    <div className="motion-panel flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border-default bg-surface px-4 py-2.5">
      <p className="font-mono text-[14px] font-medium tabular-nums text-ink-primary">{weekLabel}</p>
      <p className="inline-flex items-center gap-1.5 rounded-[5px] border border-ok-border bg-ok-bg px-2.5 py-1 text-[12px] font-medium leading-[1.45] text-ok-ink">
        <ShieldCheck size={14} strokeWidth={1.7} aria-hidden />
        {isDraft ? 'Draft Preview · ซ่อน Internal แล้ว' : 'Meeting Safe · ซ่อน Internal แล้ว'}
      </p>
    </div>
  );
}
