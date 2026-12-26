import { Clock } from 'lucide-react';
import { formatBlockerAge } from '@/lib/domain/glossary';

export function BlockerAgePill({ ageDays, waitingOn }: { ageDays: number; waitingOn?: string | null }) {
  const tone =
    ageDays >= 7 ? 'text-crit-ink border-crit-border bg-crit-bg'
    : ageDays >= 3 ? 'text-warn-ink border-warn-border bg-warn-bg'
    : 'text-ink-tertiary border-border-default bg-canvas';

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px] leading-[1.45]">
      {waitingOn ? (
        <span className="inline-flex items-center rounded-full border border-border-default bg-subtle px-2.5 py-[2px] text-[12px] font-medium leading-[1.45] text-ink-secondary">
          {`รอ: ${waitingOn}`}
        </span>
      ) : null}
      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-[2px] font-medium leading-[1.45] tabular-nums ${tone}`}>
        <Clock size={11} strokeWidth={1.75} aria-hidden className="shrink-0" />
        {formatBlockerAge(ageDays)}
      </span>
    </span>
  );
}
