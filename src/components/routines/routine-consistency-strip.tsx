'use client';

import { AlertCircle, Check, Minus } from 'lucide-react';
import type { RoutineRunStatus } from '@/types/database';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import { formatWeekLabel } from '@/lib/domain/iso-week';
import { cx } from '@/components/ui/tone';

export type HistoryCell = { week_key: string; status: RoutineRunStatus | null };

const CELL: Record<RoutineRunStatus | 'none', string> = {
  completed: 'bg-ok-bg border-[#86EFAC] text-ok-ink',
  completed_with_issues: 'bg-warn-bg border-[#F59E0B] text-warn-ink',
  pending: 'bg-surface border-dashed border-border-strong',
  skipped: 'bg-subtle border-border-default text-ink-muted',
  none: 'bg-canvas border-border-subtle',
};

/** Discrete 12-week grid (§3.6): `null` = no run existed that week, distinct from a `pending` run. */
export function RoutineConsistencyStrip({
  history12w,
  activeWeekKey,
  onSelectWeek,
}: {
  history12w: HistoryCell[];
  activeWeekKey: string;
  onSelectWeek?: (weekKey: string) => void;
}) {
  const count = (s: RoutineRunStatus) => history12w.filter((h) => h.status === s).length;
  const first = history12w[0]?.week_key.slice(5);
  const last = history12w[history12w.length - 1]?.week_key.slice(5);

  return (
    <div className="flex flex-col gap-2">
      <p className="eyebrow-en">
        12-week consistency{' '}
        <span className="font-mono normal-case tracking-normal tabular-nums">
          ({first} – {last})
        </span>
        <span className="ml-2 normal-case tracking-normal">
          · สำเร็จ {count('completed')} · มีประเด็น {count('completed_with_issues')} · รอทำ {count('pending')}
        </span>
      </p>
      <div className="flex flex-nowrap gap-1 overflow-x-auto pb-1">
        {history12w.map((h) => {
          const state = h.status ?? 'none';
          const label = `${formatWeekLabel(h.week_key)} · ${h.status ? STATUS_LABELS.routine[h.status] : 'ยังไม่มีบันทึก'}`;
          return (
            <button
              key={h.week_key}
              type="button"
              data-week={h.week_key}
              data-state={state}
              title={label}
              aria-label={label}
              aria-pressed={h.week_key === activeWeekKey}
              disabled={!onSelectWeek}
              onClick={() => onSelectWeek?.(h.week_key)}
              className={cx(
                'grid size-6 shrink-0 place-items-center rounded-[4px] border disabled:cursor-default [.meeting-mode_&]:size-[30px]',
                CELL[state],
                h.week_key === activeWeekKey && 'outline-2 outline-offset-1 outline-accent',
              )}
            >
              {state === 'completed' ? <Check size={13} strokeWidth={1.5} aria-hidden="true" /> : null}
              {state === 'completed_with_issues' ? <AlertCircle size={13} strokeWidth={1.5} aria-hidden="true" /> : null}
              {state === 'skipped' ? <Minus size={12} strokeWidth={1.5} aria-hidden="true" /> : null}
              {state === 'pending' ? <span aria-hidden="true" className="size-1.5 rounded-full border border-ink-muted" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
