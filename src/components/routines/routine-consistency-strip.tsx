import { AlertCircle, Check, Minus } from 'lucide-react';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import type { RoutineHistoryCell } from '@/types/database';

const STYLE = {
  completed: 'border-ok-border bg-ok-bg text-ok-ink',
  completed_with_issues: 'border-warn-border bg-warn-bg text-warn-ink',
  pending: 'border-dashed border-border-strong bg-surface text-ink-muted',
  skipped: 'border-border-default bg-subtle text-ink-muted',
  none: 'border-border-subtle bg-canvas',
} as const;

export function RoutineConsistencyStrip({
  history12w,
  activeWeekKey,
  onSelectWeek,
}: {
  history12w: RoutineHistoryCell[];
  activeWeekKey: string;
  onSelectWeek?: (weekKey: string) => void;
}) {
  return (
    <ul className="flex flex-nowrap gap-1.5 overflow-x-auto p-[3px]" aria-label="ความสม่ำเสมอของ Routine">
      {history12w.map((cell) => {
        const state = cell.status ?? 'none';
        const label = `${cell.week_key} · ${cell.status ? STATUS_LABELS.routine[cell.status].label : 'ไม่มีรอบบันทึก'}`;
        const isActive = cell.week_key === activeWeekKey;
        const className = `flex size-7 items-center justify-center rounded-[8px] border transition-[transform,border-color,background-color] duration-[140ms] ease-[var(--ease-editorial)] ${STYLE[state]} ${
          isActive ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''
        }`;
        const glyph =
          state === 'completed' ? <Check size={13} strokeWidth={2} aria-hidden />
          : state === 'completed_with_issues' ? <AlertCircle size={13} strokeWidth={1.8} aria-hidden />
          : state === 'skipped' ? <Minus size={12} strokeWidth={1.8} aria-hidden />
          : state === 'pending' ? <span aria-hidden className="size-1.5 rounded-full border border-current" />
          : null;

        return (
          <li key={cell.week_key} data-week={cell.week_key} data-state={state}>
            {onSelectWeek && cell.status ? (
              <button
                type="button"
                className={`${className} cursor-pointer hover:border-border-strong active:scale-[0.9] motion-reduce:active:scale-100`}
                title={label}
                aria-label={label}
                onClick={() => onSelectWeek(cell.week_key)}
              >
                {glyph}
              </button>
            ) : (
              <span className={className} title={label} role="img" aria-label={label}>
                {glyph}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
