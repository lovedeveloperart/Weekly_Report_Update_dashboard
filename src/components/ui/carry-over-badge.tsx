import { formatCarryOverPill } from '@/lib/domain/glossary';

export function CarryOverBadge({ count }: { count: number }) {
  if (count < 1) return null;
  const tone =
    count >= 3 ? 'border-crit-border bg-crit-bg text-crit-ink'
    : count === 2 ? 'border-warn-border bg-warn-bg text-warn-ink'
    : 'border-neutral-border bg-neutral-bg text-neutral-ink';
  return (
    <span
      title={`ค้างมา ${count} สัปดาห์`}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-[5px] border px-1.5 py-[2px] font-mono text-[11px] font-medium leading-[1.45] tabular-nums ${tone}`}
    >
      {formatCarryOverPill(count)}
    </span>
  );
}
