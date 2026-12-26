import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import type { RoutineAnomaly, WeeklyDiffResult } from '@/lib/domain/weekly-diff';
import type { ViewMode } from '@/types/database';

const internal = (item: object) => (item as { visibility?: string }).visibility === 'team_internal';

function Column({
  title,
  dotColor,
  count,
  more,
  children,
}: {
  title: string;
  dotColor: string;
  count: number;
  more: number;
  children: React.ReactNode;
}) {
  return (
    <section className="card print-card overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-border-subtle bg-subtle/60 px-5 py-3.5">
        <h3 className="flex items-center gap-2 text-[14.5px] font-semibold leading-[1.4] text-ink-primary">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${dotColor}`} />
          <span>{title}</span>
        </h3>
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-border-default bg-surface px-2 font-mono text-[11px] font-semibold leading-none tabular-nums text-ink-secondary">
          {count}
        </span>
      </header>
      <ul className="divide-y divide-border-subtle text-[13.5px] leading-[1.55]">
        {count === 0 ? <li className="caption px-5 py-6 text-center">ไม่มีรายการในกลุ่มนี้</li> : children}
        {more > 0 ? (
          <li className="caption bg-row-hover px-5 py-3 text-center">
            และอีก {more} รายการ (สลับเป็น Operational View เพื่อดูทั้งหมด)
          </li>
        ) : null}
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
  const active = executive
    ? carried.length
      ? carried
      : activeTasks.slice(0, 3)
    : [...activeTasks].sort((a, b) => b.carry_over_count - a.carry_over_count);
  const blocking = executive
    ? blockers.filter((b) => b.kind === 'task' || b.severity === 'high' || b.severity === 'critical' || (b.age_days ?? 0) >= 3)
    : blockers;

  const rowCls = (item: object) =>
    `space-y-1.5 px-4 py-3 transition-colors duration-[120ms] ${internal(item) ? 'internal-row' : 'hover:bg-row-hover'}`;

  return (
    <div className="grid gap-3.5 lg:grid-cols-3">
      <Column title="เสร็จแล้ว" dotColor="bg-ok-dot" count={completed.length} more={completed.length - done.length}>
        {done.map((t) => (
          <li key={t.id} className={rowCls(t)}>
            <p className="break-words text-ink-primary">{t.title}</p>
            <div className="caption flex flex-wrap items-center gap-2">
              <span>{t.workstream_name}</span>
              {internal(t) ? <InternalBadge /> : null}
            </div>
          </li>
        ))}
      </Column>

      <Column
        title="ค้างต่อ / กำลังทำ"
        dotColor="bg-accent"
        count={activeTasks.length}
        more={activeTasks.length - active.length}
      >
        {active.map((t) => (
          <li key={t.id} className={rowCls(t)}>
            <div className="flex flex-wrap items-start gap-2">
              <p className="min-w-0 flex-1 break-words text-ink-primary">{t.title}</p>
              <CarryOverBadge count={t.carry_over_count} />
            </div>
            <div className="caption flex flex-wrap items-center gap-2">
              <span>{t.workstream_name}</span>
              {internal(t) ? <InternalBadge /> : null}
            </div>
          </li>
        ))}
      </Column>

      <Column
        title="ติดขัด"
        dotColor="bg-crit-dot"
        count={blockers.length + routineAnomalies.length}
        more={blockers.length - blocking.length}
      >
        {blocking.map((b) => (
          <li key={b.id} className={rowCls(b)}>
            <div className="flex flex-wrap items-start gap-2">
              <p className="min-w-0 flex-1 break-words text-ink-primary">{b.title}</p>
              <CarryOverBadge count={b.carry_over_count} />
            </div>
            <div className="caption flex flex-wrap items-center gap-1.5">
              <span>{b.workstream_name}</span>
              {b.severity ? <StatusPill domain="severity" value={b.severity} /> : <StatusPill domain="task" value="blocked" />}
              {b.age_days !== undefined ? <BlockerAgePill ageDays={b.age_days} waitingOn={b.waiting_on} /> : null}
              {internal(b) ? <InternalBadge /> : null}
            </div>
          </li>
        ))}
        {routineAnomalies.map((r) => (
          <li key={r.id} className="space-y-1.5 px-4 py-3 transition-colors duration-[120ms] hover:bg-row-hover">
            <p className="break-words text-ink-primary">{r.notes || 'Routine มีประเด็น'}</p>
            <div className="caption flex flex-wrap items-center gap-2">
              <span>{r.workstream_name} · <span className="font-mono">{r.week_key.slice(5)}</span></span>
              <StatusPill domain="routine" value="completed_with_issues" />
            </div>
          </li>
        ))}
      </Column>
    </div>
  );
}
