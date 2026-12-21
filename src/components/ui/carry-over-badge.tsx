import { formatCarryOverPill } from '@/lib/domain/glossary';
import { TONE_CLASSES, cx } from './tone';

/** `ค้าง {n}W`. Callers render it only for active work in active/maintenance workstreams (§3.4). */
export function CarryOverBadge({ count }: { count: number }) {
  const pill = formatCarryOverPill(count);
  if (!pill) return null;
  return (
    <span
      title={pill.tooltip}
      className={cx(
        'inline-flex items-center whitespace-nowrap rounded-[4px] border px-1.5 py-[2px] font-mono text-[11px] font-medium leading-[1.45] tabular-nums',
        TONE_CLASSES[pill.tone],
      )}
    >
      {pill.label}
    </span>
  );
}
