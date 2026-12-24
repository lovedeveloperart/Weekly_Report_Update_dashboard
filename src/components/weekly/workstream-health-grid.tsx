import Link from 'next/link';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { StatusPill } from '@/components/ui/status-pill';
import type { SnapshotWorkstream, ViewMode } from '@/types/database';

export function cadenceLine(w: SnapshotWorkstream): string {
  const cycle = w.cycles[0];
  if (cycle) return `Matched ${cycle.summary.matched}/${cycle.summary.total} · Mismatch ${cycle.summary.mismatch} · พร้อมส่ง Head ${cycle.summary.ready_for_head}`;
  const routine = w.routine_runs[0];
  if (routine) {
    const done = routine.step_states.filter((s) => s.checked).length;
    return `Routine ${routine.week_key.slice(5)}: ${done}/${routine.step_states.length} ขั้นตอน`;
  }
  const blockers = w.open_issues.length + w.active_tasks.filter((t) => t.status === 'blocked').length;
  if (blockers) return `ติดขัด ${blockers} รายการ`;
  return w.status === 'maintenance' ? 'Maintenance' : 'ไม่มีรายการติดขัด';
}

export function WorkstreamHealthGrid({ workstreams, viewMode }: { workstreams: SnapshotWorkstream[]; viewMode: ViewMode }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {workstreams.map((w) => (
        <li key={w.id} className="card print-card flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/workstreams/${w.slug}`} className="section-title link !text-ink-primary">{w.name}</Link>
          </div>
          <div><StatusPill domain="health" value={w.health} /></div>
          <p className="caption">{w.current_phase || '—'}</p>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[20px] tabular-nums">{w.progress_percent}%</span>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-inset" aria-hidden>
              <span className="block h-full bg-accent" style={{ width: `${w.progress_percent}%` }} />
            </span>
          </div>
          <p className="text-[12px] leading-[1.55] text-ink-secondary">{cadenceLine(w)}</p>
          {w.routine_runs[0] ? (
            <RoutineConsistencyStrip history12w={w.routine_runs[0].history_12w.slice(-4)} activeWeekKey={w.routine_runs[0].week_key} />
          ) : null}
          {viewMode === 'operational' ? (
            <div className="mt-auto border-t border-border-subtle pt-2 text-[12px] leading-[1.55]">
              <p>งานเสร็จ {w.completed_tasks.length} · กำลังดำเนินการ {w.active_tasks.length}</p>
              <ul>
                {w.milestones.slice(0, 3).map((m) => (
                  <li key={m.id} className="caption flex justify-between gap-2"><span className="truncate py-[2px]">{m.title}</span><span className="tabular-nums">{m.progress_percent}%</span></li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
