'use client';

import { CheckSquare, Square } from 'lucide-react';
import { useState } from 'react';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { StatusPill } from '@/components/ui/status-pill';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import type { ReconciliationStatus, SnapshotCycle, SnapshotWorkstream } from '@/types/database';

/** Read-only, non-financial cycle table. The filter is hidden on paper (`filterable={false}`). */
export function CycleReadinessTable({
  cycle,
  maskAliases,
  filterable = true,
}: {
  cycle: SnapshotCycle;
  maskAliases: boolean;
  filterable?: boolean;
}) {
  const [filter, setFilter] = useState<'all' | ReconciliationStatus>('all');
  const rows = cycle.entities.filter((e) => filter === 'all' || e.reconciliation_status === filter);
  const stageLabel = (e: SnapshotCycle['entities'][number]) =>
    e.current_stage_label ?? cycle.stages.find((s) => s.id === e.current_stage_id)?.label ?? '—';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] leading-[1.5] text-ink-secondary tabular-nums">
          <span className="font-semibold text-ink-primary">{cycle.name}</span>
          <span>Matched <strong className="text-ok-ink">{cycle.summary.matched}</strong>/{cycle.summary.total}</span>
          <span>Mismatch <strong className={cycle.summary.mismatch > 0 ? 'text-crit-ink' : 'text-ink-primary'}>{cycle.summary.mismatch}</strong></span>
          <span>รอตรวจ {cycle.summary.not_checked}</span>
          <span>พร้อมส่ง Head <strong className="text-accent">{cycle.summary.ready_for_head}</strong></span>
        </div>
        {filterable ? (
          <select
            className="input no-print !min-h-8 !w-auto !py-1 text-[12px]"
            aria-label="กรองสถานะ"
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
          >
            <option value="all">ทุกสถานะ</option>
            {Object.entries(STATUS_LABELS.reconciliation).map(([value, s]) => (
              <option key={value} value={value}>{s.label}</option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-[14px] border border-border-default">
        <table className="table">
          <thead>
            <tr>
              <th>Distributor</th>
              <th>ขั้นตอน</th>
              <th>Reconciliation</th>
              <th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const label = formatCycleEntityLabel(e, maskAliases);
              return (
                <tr key={e.id}>
                  <td className="font-mono font-medium text-ink-primary">
                    {label.primary}
                    {label.secondary ? <span className="caption block font-mono font-normal">{label.secondary}</span> : null}
                  </td>
                  <td className="text-ink-secondary">{stageLabel(e)}</td>
                  <td><StatusPill domain="reconciliation" value={e.reconciliation_status} /></td>
                  <td className="max-w-[38ch] text-ink-secondary">{e.variance_note || '—'}</td>
                </tr>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="caption py-5 text-center">ไม่พบรายการที่ตรงกับตัวกรอง</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RoutineLog({ workstream }: { workstream: SnapshotWorkstream }) {
  return (
    <div className="space-y-4">
      {workstream.routine_runs.map((run) => (
        <div key={run.template_id} className="space-y-3 rounded-[14px] border border-border-default bg-row-hover/65 p-4.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13.5px] font-semibold leading-[1.45] text-ink-primary">
              {run.template_name}{' '}
              <span className="ml-1 font-mono text-[12px] font-medium text-ink-tertiary tabular-nums">
                {run.week_key}
              </span>
            </p>
            <StatusPill domain="routine" value={run.status} />
          </div>

          <ul className="grid gap-1.5 text-[13px] leading-[1.55] sm:grid-cols-2">
            {[...run.step_states]
              .sort((a, b) => a.order - b.order)
              .map((s) => (
                <li
                  key={s.step_id}
                  className={`flex items-start gap-2 ${s.checked ? 'text-ink-primary' : 'text-ink-tertiary'}`}
                >
                  {s.checked ? (
                    <CheckSquare size={15} strokeWidth={1.6} aria-hidden className="mt-[3px] shrink-0 text-ok-ink" />
                  ) : (
                    <Square size={15} strokeWidth={1.5} aria-hidden className="mt-[3px] shrink-0 text-ink-muted" />
                  )}
                  <span className="min-w-0">{s.title}</span>
                </li>
              ))}
          </ul>

          {run.notes ? (
            <p className="max-w-[68ch] rounded-[12px] border border-border-subtle bg-surface px-3.5 py-2.5 text-[13px] leading-[1.6] text-ink-secondary">
              {run.notes}
            </p>
          ) : null}

          <RoutineConsistencyStrip history12w={run.history_12w} activeWeekKey={run.week_key} />
        </div>
      ))}
    </div>
  );
}
