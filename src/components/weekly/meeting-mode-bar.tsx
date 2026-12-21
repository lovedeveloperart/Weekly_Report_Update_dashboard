import { ShieldCheck } from 'lucide-react';

/** Presenter context line: week, safety indicator and current section (§5.2). */
export function MeetingModeBar({ weekLabel, isDraft, sectionIndex, sectionCount, sectionLabel }: { weekLabel: string; isDraft: boolean; sectionIndex: number; sectionCount: number; sectionLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="font-mono text-[13px] tabular-nums text-ink-secondary">{weekLabel}</span>
      <span className="text-[12.5px] text-ink-tertiary">
        Section <span className="font-mono tabular-nums">{sectionIndex + 1} / {sectionCount}</span> : {sectionLabel}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-ok-border bg-ok-bg px-2 py-1 text-[12.5px] text-ok-ink">
        <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" />
        {isDraft ? 'Draft Preview' : 'Meeting Safe'} · ซ่อน Internal แล้ว
      </span>
    </div>
  );
}
