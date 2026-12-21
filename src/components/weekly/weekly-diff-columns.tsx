import { AlertCircle, AlertTriangle, Check, CornerDownRight, Lock } from 'lucide-react';
import type { ViewMode } from '@/types/database';
import type { DiffActive, DiffAnomaly, DiffBlocker, DiffCompleted } from '@/lib/domain/weekly-view';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';

function Column({ title, count, children, empty }: { title: string; count: number; children: React.ReactNode; empty: string }) {
  return (
    <section className="flex min-w-0 flex-col rounded-[8px] border border-border-default bg-surface">
      <header className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <h3 className="text-[13px] font-semibold leading-[1.4] text-ink-primary">{title}</h3>
        <span className="font-mono text-[12px] tabular-nums text-ink-tertiary">{count}</span>
      </header>
      <ul className="flex flex-col divide-y divide-border-subtle px-4">{count ? children : <li className="py-4 text-[13px] text-ink-tertiary">{empty}</li>}</ul>
    </section>
  );
}

const InternalMark = ({ v }: { v?: string }) =>
  v === 'team_internal' ? (
    <span className="ml-1 inline-flex items-center gap-0.5 align-middle text-[11px] text-internal-ink">
      <Lock size={11} strokeWidth={1.5} aria-hidden="true" /> Internal
    </span>
  ) : null;

/** Weekly Diff (done / carry-over & active / blockers waiting on whom), §5.1B–C. */
export function WeeklyDiffColumns({
  completed,
  activeTasks,
  blockers,
  routineAnomalies,
  viewMode,
}: {
  completed: DiffCompleted[];
  activeTasks: DiffActive[];
  blockers: DiffBlocker[];
  routineAnomalies: DiffAnomaly[];
  viewMode: ViewMode;
}) {
  const operational = viewMode === 'operational';
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Column title="เสร็จแล้ว · Completed" count={completed.length} empty="ยังไม่มีงานที่ปิดในรอบนี้">
        {completed.map((c) => (
          <li key={`${c.kind}-${c.id}`} className="flex gap-2 py-2.5">
            <Check size={14} strokeWidth={1.5} aria-hidden="true" className="mt-1 shrink-0 text-ok-ink" />
            <span className="min-w-0 text-[13.5px] leading-[1.55] text-ink-primary">
              {c.title}
              <InternalMark v={c.visibility} />
              <span className="block text-[12px] text-ink-tertiary">
                {c.workstream_name}
                {c.kind === 'issue' ? ' · แก้ปัญหาแล้ว' : ''}
                {operational && c.kind === 'issue' && c.resolution_note ? ` — ${c.resolution_note}` : ''}
              </span>
            </span>
          </li>
        ))}
      </Column>

      <Column title={operational ? 'กำลังทำ & ค้างต่อ · Active' : 'ค้างต่อ · Carry-over'} count={activeTasks.length} empty="ไม่มีงานค้างจากสัปดาห์ก่อน">
        {activeTasks.map((t) => (
          <li key={t.id} className="flex gap-2 py-2.5">
            <CornerDownRight size={14} strokeWidth={1.5} aria-hidden="true" className="mt-1 shrink-0 text-ink-muted" />
            <span className="min-w-0 flex-1 text-[13.5px] leading-[1.55] text-ink-primary">
              {t.title}
              <InternalMark v={t.visibility} />
              <span className="block text-[12px] text-ink-tertiary">
                {t.workstream_name}
                {operational && t.status ? ` · ${STATUS_LABELS.task[t.status as keyof typeof STATUS_LABELS.task] ?? t.status}` : ''}
                {t.owner_name ? ` · ${t.owner_name}` : ''}
              </span>
            </span>
            <CarryOverBadge count={t.carry_over_count} />
          </li>
        ))}
      </Column>

      <Column title="ติดขัด · Blockers" count={blockers.length + routineAnomalies.length} empty="ไม่มีปัญหาติดขัดเปิดอยู่ในขณะนี้">
        {routineAnomalies.map((r) => (
          <li key={`r-${r.id}`} className="flex gap-2 py-2.5">
            <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" className="mt-1 shrink-0 text-warn-ink" />
            <span className="min-w-0 text-[13.5px] leading-[1.55] text-ink-primary">
              {r.notes || 'Routine มีประเด็น'}
              <InternalMark v={r.visibility} />
              <span className="block text-[12px] text-ink-tertiary">
                Routine · {r.workstream_name} · <span className="font-mono tabular-nums">{r.week_key}</span>
              </span>
            </span>
          </li>
        ))}
        {blockers.map((b) => (
          <li key={b.id} className="flex gap-2 py-2.5">
            <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" className={cx('mt-1 shrink-0', b.severity === 'critical' || b.severity === 'high' ? 'text-crit-ink' : 'text-ink-muted')} />
            <span className="min-w-0 flex-1 text-[13.5px] leading-[1.55] text-ink-primary">
              {b.title}
              <InternalMark v={b.visibility} />
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-tertiary">
                {b.workstream_name}
                {operational ? <StatusPill domain="issueSeverity" value={b.severity} /> : null}
                <BlockerAgePill ageDays={b.age_days} waitingOn={b.waiting_on} />
                <CarryOverBadge count={b.carry_over_count} />
              </span>
            </span>
          </li>
        ))}
      </Column>
    </div>
  );
}
