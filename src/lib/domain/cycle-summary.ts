import type { CycleEntityRow, CycleStage, CycleSummary } from '@/types/database';

export function computeCycleSummary(
  stages: CycleStage[],
  entities: Array<Pick<CycleEntityRow, 'current_stage_id' | 'reconciliation_status'>>,
): CycleSummary {
  const inStages = (ids: Set<string>) => entities.filter((e) => ids.has(e.current_stage_id)).length;
  const ids = (test: (s: CycleStage) => boolean) => new Set(stages.filter(test).map((s) => s.id));
  const byStatus = (status: string) => entities.filter((e) => e.reconciliation_status === status).length;

  return {
    total: entities.length,
    matched: byStatus('matched'),
    mismatch: byStatus('mismatch'),
    not_checked: byStatus('not_checked'),
    ready_for_head: inStages(ids((s) => s.counts_as_ready_for_head)),
    ready_for_meeting: inStages(ids((s) => s.is_terminal)),
    stage_counts: [...stages]
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ stage_id: s.id, label: s.label, count: inStages(new Set([s.id])) })),
  };
}
