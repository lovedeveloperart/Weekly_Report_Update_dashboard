import Link from 'next/link';
import { AlertCircle, Check, Minus } from 'lucide-react';
import type { ViewMode } from '@/types/database';
import type { ViewWorkstream } from '@/lib/domain/weekly-view';
import { formatBlockerAge } from '@/lib/domain/glossary';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';

const MINI: Record<string, string> = {
  completed: 'bg-ok-bg border-[#86EFAC] text-ok-ink',
  completed_with_issues: 'bg-warn-bg border-[#F59E0B] text-warn-ink',
  pending: 'bg-surface border-dashed border-border-strong',
  skipped: 'bg-subtle border-border-default text-ink-muted',
};

function CadenceLine({ w }: { w: ViewWorkstream }) {
  const run = w.routine_runs.find((r) => r.visibility === 'leadership_visible') ?? w.routine_runs[0];
  if (run) {
    const last4 = run.history_12w.slice(-4);
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-[12.5px] leading-[1.45] text-ink-secondary">
          Routine {run.week_key.slice(5)}: {run.status === 'completed' ? 'เรียบร้อย' : run.status === 'completed_with_issues' ? 'มีประเด็น' : run.status === 'skipped' ? 'ข้ามรอบ' : 'ยังไม่ทำ'}
        </span>
        <span className="flex gap-1" aria-label="4 สัปดาห์ล่าสุด">
          {last4.map((h) => (
            <span key={h.week_key} title={h.week_key} className={cx('grid size-5 place-items-center rounded-[4px] border', h.status ? MINI[h.status] : 'border-border-subtle bg-canvas')}>
              {h.status === 'completed' ? <Check size={11} strokeWidth={1.5} aria-hidden="true" /> : null}
              {h.status === 'completed_with_issues' ? <AlertCircle size={11} strokeWidth={1.5} aria-hidden="true" /> : null}
              {h.status === 'skipped' ? <Minus size={11} strokeWidth={1.5} aria-hidden="true" /> : null}
            </span>
          ))}
        </span>
      </div>
    );
  }
  const cycle = w.cycles[0];
  if (cycle) {
    const s = cycle.summary;
    return (
      <span className="text-[12.5px] leading-[1.5] text-ink-secondary tabular-nums">
        {cycle.name}: Matched {s.matched}/{s.total} · Mismatch {s.mismatch} · พร้อมส่ง Head {s.ready_for_head}
      </span>
    );
  }
  const worst = [...w.open_issues].sort((a, b) => b.age_days - a.age_days)[0];
  if (worst) {
    return (
      <span className="text-[12.5px] leading-[1.5] text-ink-secondary">
        Blocker: {w.open_issues.length} ราย · {formatBlockerAge(worst.age_days).label}
        {worst.waiting_on ? ` (${worst.waiting_on})` : ''}
      </span>
    );
  }
  return <span className="text-[12.5px] leading-[1.5] text-ink-tertiary">{w.status === 'maintenance' ? 'Maintenance · Stable' : 'ไม่มีประเด็นค้าง'}</span>;
}

/** Workstreams overview: health, phase, % bar and one cadence highlight per card (§5.1B). */
export function WorkstreamHealthGrid({ workstreams, viewMode }: { workstreams: ViewWorkstream[]; viewMode: ViewMode }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {workstreams.map((w) => {
        const done = w.completed_tasks.length;
        const active = w.active_tasks.length;
        return (
          <li key={w.id} className="flex flex-col gap-2.5 rounded-[8px] border border-border-default bg-surface px-4 py-3.5">
            <div className="flex items-start justify-between gap-2">
              <Link href={`/workstreams/${w.slug}`} className="text-[14px] font-semibold leading-[1.4] text-ink-primary hover:underline">
                {w.name}
              </Link>
              <StatusPill domain="health" value={w.health} />
            </div>
            <span className="truncate py-[2px] text-[12.5px] leading-[1.45] text-ink-tertiary">{w.current_phase || '—'}</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[20px] font-semibold tabular-nums leading-[1.2] text-ink-primary [.meeting-mode_&]:text-[26px]">{w.progress_percent}%</span>
              <span className="h-1 flex-1 overflow-hidden rounded-full bg-inset">
                <span className="block h-full bg-accent" style={{ width: `${w.progress_percent}%` }} />
              </span>
            </div>
            <CadenceLine w={w} />
            {viewMode === 'operational' ? (
              <div className="flex flex-col gap-1 border-t border-border-subtle pt-2 text-[12px] leading-[1.45] text-ink-tertiary">
                <span className="tabular-nums">
                  เสร็จ {done} · กำลังทำ {active} · ปัญหา {w.open_issues.length}
                </span>
                {w.milestones.slice(0, 2).map((m) => (
                  <span key={m.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate py-[2px]">{m.title}</span>
                    <span className="font-mono tabular-nums">{m.progress_percent}%</span>
                  </span>
                ))}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
