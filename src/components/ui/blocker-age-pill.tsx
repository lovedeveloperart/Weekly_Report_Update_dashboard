import { formatBlockerAge } from '@/lib/domain/glossary';

export function BlockerAgePill({ ageDays, waitingOn }: { ageDays: number; waitingOn?: string | null }) {
  const tone = ageDays >= 7 ? 'text-crit-ink' : ageDays >= 3 ? 'text-warn-ink' : 'text-ink-tertiary';
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px] leading-[1.45]">
      {waitingOn ? <span className="rounded-[4px] bg-subtle px-1.5 py-[2px]">{`รอ: ${waitingOn}`}</span> : null}
      <span className={`font-medium tabular-nums ${tone}`}>{formatBlockerAge(ageDays)}</span>
    </span>
  );
}
