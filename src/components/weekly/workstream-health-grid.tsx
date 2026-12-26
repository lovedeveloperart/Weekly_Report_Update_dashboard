import Link from 'next/link';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { StatusPill } from '@/components/ui/status-pill';
import type { SnapshotWorkstream, ViewMode } from '@/types/database';

const BAR_COLOR = {
  on_track: 'bg-ok-dot',
  at_risk: 'bg-warn-dot',
  blocked: 'bg-crit-dot',
} as const;

export function cadenceLine(w: SnapshotWorkstream): string {
  const cycle = w.cycles[0];
  if (cycle) {
    return `Matched ${cycle.summary.matched}/${cycle.summary.total} · Mismatch ${cycle.summary.mismatch} · พร้อมส่ง Head ${cycle.summary.ready_for_head}`;
  }
  const routine = w.routine_runs[0];
  if (routine) {
    const done = routine.step_states.filter((s) => s.checked).length;
    return `Routine ${routine.week_key.slice(5)}: ${done}/${routine.step_states.length} ขั้นตอน`;
  }
  const blockers = w.open_issues.length + w.active_tasks.filter((t) => t.status === 'blocked').length;
  if (blockers) return `ติดขัด ${blockers} รายการ`;
  return w.status === 'maintenance' ? 'Maintenance' : 'ไม่มีรายการติดขัด';
}

export function WorkstreamHealthGrid({
  workstreams,
  viewMode,
}: {
  workstreams: SnapshotWorkstream[];
  viewMode: ViewMode;
}) {
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {workstreams.map((w) => (
        <li
          key={w.id}
          className="card print-card flex flex-col gap-3 p-4 transition-colors duration-[140ms] hover:border-border-strong"
        >
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/workstreams/${w.slug}`}
              className="min-w-0 text-[15px] font-semibold leading-[1.4] text-ink-primary underline-offset-[3px] hover:text-accent hover:underline"
            >
              {w.name}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusPill domain="health" value={w.health} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="caption min-w-0 truncate py-[1px]">{w.current_phase || '—'}</p>
              <span className="shrink-0 font-mono text-[15px] font-semibold leading-none tabular-nums text-ink-primary">
                {w.progress_percent}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-inset" aria-hidden>
              <span
                className={`block h-full rounded-full transition-all duration-[200ms] ${BAR_COLOR[w.health]}`}
                style={{ width: `${Math.max(0, Math.min(100, w.progress_percent))}%` }}
              />
            </div>
          </div>

          <p className="text-[12.5px] leading-[1.55] text-ink-secondary">{cadenceLine(w)}</p>

          {w.routine_runs[0] ? (
            <div className="pt-0.5">
              <RoutineConsistencyStrip
                history12w={w.routine_runs[0].history_12w.slice(-4)}
                activeWeekKey={w.routine_runs[0].week_key}
              />
            </div>
          ) : null}

          {viewMode === 'operational' ? (
            <div className="mt-auto space-y-1.5 border-t border-border-subtle pt-3 text-[12px] leading-[1.5]">
              <p className="font-medium text-ink-secondary tabular-nums">
                เสร็จ {w.completed_tasks.length} · กำลังทำ {w.active_tasks.length}
              </p>
              {w.milestones.length ? (
                <ul className="space-y-1">
                  {w.milestones.slice(0, 3).map((m) => (
                    <li key={m.id} className="caption flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate py-[1px]">{m.title}</span>
                      <span className="shrink-0 font-mono tabular-nums text-ink-secondary">{m.progress_percent}%</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
