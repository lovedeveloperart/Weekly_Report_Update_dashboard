import { formatBlockerAge, waitingOnChip } from '@/lib/domain/glossary';
import { cx } from './tone';

const AGE_INK = { neutral: 'text-ink-tertiary', ochre: 'text-warn-ink', brick: 'text-crit-ink' } as const;

/** `เปิดวันนี้` / `ค้าง {n} วัน` next to a `รอ: {waiting_on}` chip (§3.4). */
export function BlockerAgePill({ ageDays, waitingOn }: { ageDays: number; waitingOn?: string | null }) {
  const age = formatBlockerAge(ageDays);
  const ink = AGE_INK[age.tone as keyof typeof AGE_INK] ?? AGE_INK.neutral;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cx('whitespace-nowrap font-mono text-[12px] font-medium leading-[1.45] tabular-nums', ink)}>
        {age.label}
      </span>
      {waitingOn ? (
        <span className="whitespace-nowrap rounded-[4px] border border-border-default bg-subtle px-1.5 py-[2px] text-[12px] leading-[1.45] text-ink-primary">
          {waitingOnChip(waitingOn)}
        </span>
      ) : null}
    </span>
  );
}
