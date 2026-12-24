'use client';

import { useState } from 'react';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { StatusPill } from '@/components/ui/status-pill';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import type { ReconciliationStatus, SnapshotCycle, SnapshotWorkstream } from '@/types/database';

/** Read-only, non-financial cycle table. The filter is hidden on paper (`filterable={false}`). */
export function CycleReadinessTable({ cycle, maskAliases, filterable = true }: { cycle: SnapshotCycle; maskAliases: boolean; filterable?: boolean }) {
  const [filter, setFilter] = useState<'all' | ReconciliationStatus>('all');
  const rows = cycle.entities.filter((e) => filter === 'all' || e.reconciliation_status === filter);
  const stageLabel = (e: SnapshotCycle['entities'][number]) =>
    e.current_stage_label ?? cycle.stages.find((s) => s.id === e.current_stage_id)?.label ?? '—';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="caption tabular-nums">
          {cycle.name} · Matched {cycle.summary.matched}/{cycle.summary.total} · Mismatch {cycle.summary.mismatch} · รอตรวจ {cycle.summary.not_checked} · พร้อมส่ง Head {cycle.summary.ready_for_head}
        </p>
        {filterable ? (
          <select className="input no-print !w-auto" aria-label="กรองสถานะ" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="all">ทุกสถานะ</option>
            {Object.entries(STATUS_LABELS.reconciliation).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
          </select>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead><tr><th>Distributor</th><th>ขั้นตอน</th><th>Reconciliation</th><th>หมายเหตุ</th></tr></thead>
          <tbody>
            {rows.map((e) => {
              const label = formatCycleEntityLabel(e, maskAliases);
              return (
                <tr key={e.id}>
                  <td className="font-mono">{label.primary}{label.secondary ? <span className="caption block">{label.secondary}</span> : null}</td>
                  <td>{stageLabel(e)}</td>
                  <td><StatusPill domain="reconciliation" value={e.reconciliation_status} /></td>
                  <td>{e.variance_note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RoutineLog({ workstream }: { workstream: SnapshotWorkstream }) {
  return (
    <>
      {workstream.routine_runs.map((run) => (
        <div key={run.template_id} className="space-y-2">
          <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium leading-[1.55]">
            {run.template_name} · <span className="font-mono">{run.week_key}</span>
            <StatusPill domain="routine" value={run.status} />
          </p>
          <ul className="text-[13px] leading-[1.6]">
            {[...run.step_states].sort((a, b) => a.order - b.order).map((s) => (
              <li key={s.step_id}>{s.checked ? '[x]' : '[ ]'} {s.title}</li>
            ))}
          </ul>
          {run.notes ? <p className="max-w-[68ch] leading-[1.65]">{run.notes}</p> : null}
          <RoutineConsistencyStrip history12w={run.history_12w} activeWeekKey={run.week_key} />
        </div>
      ))}
    </>
  );
}
