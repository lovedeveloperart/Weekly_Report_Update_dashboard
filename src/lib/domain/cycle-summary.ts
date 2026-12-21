import type { CycleStage, ReconciliationStatus, SnapshotCycleSummary } from '@/types/database';

/** Live equivalent of the SQL cycle summary frozen in snapshots (same shape and rules). */
export function computeCycleSummary(
  stages: CycleStage[],
  entities: { current_stage_id: string; reconciliation_status: ReconciliationStatus | string }[],
): SnapshotCycleSummary {
  const stageById = new Map(stages.map((s) => [s.id, s]));
  const count = (pred: (e: (typeof entities)[number]) => boolean) => entities.filter(pred).length;
  return {
    total: entities.length,
    matched: count((e) => e.reconciliation_status === 'matched'),
    mismatch: count((e) => e.reconciliation_status === 'mismatch'),
    not_checked: count((e) => e.reconciliation_status === 'not_checked'),
    ready_for_head: count((e) => stageById.get(e.current_stage_id)?.counts_as_ready_for_head === true),
    ready_for_meeting: count((e) => stageById.get(e.current_stage_id)?.is_terminal === true),
    stage_counts: [...stages]
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ stage_id: s.id, label: s.label, count: count((e) => e.current_stage_id === s.id) })),
  };
}

/** `พร้อมส่ง Head {ready}/{total} เจ้า · Matched {m} · Mismatch {x} · รอตรวจ {n}` */
export function formatCycleReadiness(s: SnapshotCycleSummary): string {
  return `พร้อมส่ง Head ${s.ready_for_head}/${s.total} เจ้า · Matched ${s.matched} · Mismatch ${s.mismatch} · รอตรวจ ${s.not_checked}`;
}
