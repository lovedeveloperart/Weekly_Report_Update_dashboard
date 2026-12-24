import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import type { RoutineAnomaly, WeeklyDiffResult } from '@/lib/domain/weekly-diff';
import type { ViewMode } from '@/types/database';

const internal = (item: object) => (item as { visibility?: string }).visibility === 'team_internal';
const rowClass = (item: object) => `py-2 ${internal(item) ? 'internal-row pl-2' : ''}`;

function Column({ title, count, more, children }: { title: string; count: number; more: number; children: React.ReactNode }) {
  return (
    <section className="card print-card">
      <header className="card-head !px-4"><h3 className="section-title">{title} ({count})</h3></header>
      <ul className="divide-y divide-border-subtle px-4 py-1 text-[13px] leading-[1.55]">
        {count === 0 ? <li className="caption py-2">ไม่มีรายการ</li> : children}
        {more > 0 ? <li className="caption py-2">และอีก {more} รายการ (ดูใน Operational View)</li> : null}
      </ul>
    </section>
  );
}

export function WeeklyDiffColumns({
  completed,
  activeTasks,
  blockers,
  routineAnomalies,
  viewMode,
}: Omit<WeeklyDiffResult, 'routineAnomalies'> & { routineAnomalies: RoutineAnomaly[]; viewMode: ViewMode }) {
  const executive = viewMode === 'executive';
  const done = executive ? completed.slice(0, 5) : completed;
  const carried = activeTasks.filter((t) => t.carry_over_count >= 1);
  const active = executive ? (carried.length ? carried : activeTasks.slice(0, 3)) : [...activeTasks].sort((a, b) => b.carry_over_count - a.carry_over_count);
  const blocking = executive
    ? blockers.filter((b) => b.kind === 'task' || b.severity === 'high' || b.severity === 'critical' || (b.age_days ?? 0) >= 3)
    : blockers;

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Column title="เสร็จแล้ว" count={completed.length} more={completed.length - done.length}>
        {done.map((t) => (
          <li key={t.id} className={rowClass(t)}>
            <p className="break-words">{t.title}</p>
            <p className="caption">{t.workstream_name} {internal(t) ? <InternalBadge /> : null}</p>
          </li>
        ))}
      </Column>
      <Column title="ค้างต่อ / กำลังทำ" count={activeTasks.length} more={activeTasks.length - active.length}>
        {active.map((t) => (
          <li key={t.id} className={rowClass(t)}>
            <p className="break-words">{t.title} <CarryOverBadge count={t.carry_over_count} /></p>
            <p className="caption">{t.workstream_name} {internal(t) ? <InternalBadge /> : null}</p>
          </li>
        ))}
      </Column>
      <Column title="ติดขัด" count={blockers.length + routineAnomalies.length} more={blockers.length - blocking.length}>
        {blocking.map((b) => (
          <li key={b.id} className={rowClass(b)}>
            <p className="break-words">{b.title} <CarryOverBadge count={b.carry_over_count} /></p>
            <p className="caption flex flex-wrap items-center gap-2">
              {b.workstream_name}
              {b.severity ? <StatusPill domain="severity" value={b.severity} /> : <StatusPill domain="task" value="blocked" />}
              {b.age_days !== undefined ? <BlockerAgePill ageDays={b.age_days} waitingOn={b.waiting_on} /> : null}
              {internal(b) ? <InternalBadge /> : null}
            </p>
          </li>
        ))}
        {routineAnomalies.map((r) => (
          <li key={r.id} className="py-2">
            <p className="break-words">{r.notes || 'Routine มีประเด็น'}</p>
            <p className="caption flex flex-wrap items-center gap-2">
              {r.workstream_name} · {r.week_key.slice(5)}
              <StatusPill domain="routine" value="completed_with_issues" />
            </p>
          </li>
        ))}
      </Column>
    </div>
  );
}
