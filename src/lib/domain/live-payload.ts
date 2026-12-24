// Builds a SnapshotPayloadV1 from live rows, so the Live view and frozen snapshots share one
// renderer. Mirrors `_build_visibility_payload` in migration 0003.
import type {
  CycleDefinitionRow, CycleEntityRow, DeliverableRow, IssueRow, MilestoneRow, RoutineRunRow,
  RoutineTemplateRow, SnapshotPayloadV1, SnapshotRoutineRun, SnapshotWorkstream, TaskRow,
  TeamRosterMember, Visibility, WorkstreamRow,
} from '@/types/database';
import { computeCycleSummary } from './cycle-summary';
import { computeIssueAgeDays, getBangkokIsoWeek, weekRangeOf } from './iso-week';

export interface LiveDiffInput {
  now?: Date;
  /** Only admin/editor live views include team_internal rows. */
  includeInternal: boolean;
  workstreams: WorkstreamRow[];
  tasks?: TaskRow[];
  issues?: IssueRow[];
  milestones?: MilestoneRow[];
  deliverables?: DeliverableRow[];
  routineTemplates?: RoutineTemplateRow[];
  routineRuns?: RoutineRunRow[];
  cycles?: CycleDefinitionRow[];
  cycleEntities?: CycleEntityRow[];
  roster?: TeamRosterMember[];
}

export function routineHistory(
  runs: RoutineRunRow[],
  templateId: string,
  weekKey: string,
): SnapshotRoutineRun['history_12w'] {
  const monday = new Date(`${weekRangeOf(weekKey).weekStart}T00:00:00+07:00`).getTime();
  return Array.from({ length: 12 }, (_, i) => {
    const key = getBangkokIsoWeek(new Date(monday - (11 - i) * 7 * 86_400_000)).weekKey;
    const run = runs.find((r) => r.template_id === templateId && r.week_key === key);
    return { week_key: key, status: run?.status ?? (key === weekKey ? 'pending' : null) };
  });
}

export function buildLivePayload(input: LiveDiffInput): SnapshotPayloadV1 {
  const now = input.now ?? new Date();
  const week = getBangkokIsoWeek(now);
  const visible = <T extends { visibility: Visibility }>(rows: T[] = []) =>
    input.includeInternal ? rows : rows.filter((r) => r.visibility === 'leadership_visible');
  const names = new Map((input.roster ?? []).map((m) => [m.id, m.full_name]));
  const name = (id: string | null | undefined) => (id ? (names.get(id) ?? null) : null);

  const tasks = visible(input.tasks);
  const issues = visible(input.issues);
  const milestones = visible(input.milestones);
  const runs = visible(input.routineRuns);
  const entities = visible(input.cycleEntities);

  const workstreams: SnapshotWorkstream[] = input.workstreams
    .filter((w) => w.status === 'active' || w.status === 'maintenance')
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((w) => {
      const mine = <T extends { workstream_id: string }>(rows: T[]) => rows.filter((r) => r.workstream_id === w.id);
      const task = (t: TaskRow) => ({ ...t, owner_name: name(t.owner_id) });
      const issue = (i: IssueRow) => ({ ...i, owner_name: name(i.owner_id), age_days: computeIssueAgeDays(i.opened_at, now) });
      const templates = w.enabled_modules.weekly_routine
        ? mine(input.routineTemplates ?? []).filter((t) => t.is_active)
        : [];

      return {
        ...w,
        owner_name: name(w.owner_id),
        milestones: mine(milestones).sort((a, b) => a.sort_order - b.sort_order),
        completed_tasks: mine(tasks).filter((t) => t.status === 'done' && !t.captured_in_snapshot_id).map(task),
        active_tasks: mine(tasks)
          .filter((t) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'blocked')
          .sort((a, b) => b.carry_over_count - a.carry_over_count)
          .map(task),
        open_issues: mine(issues).filter((i) => i.status !== 'resolved').map(issue),
        resolved_issues: mine(issues).filter((i) => i.status === 'resolved' && !i.captured_in_snapshot_id).map(issue),
        routine_runs: templates.flatMap((tpl) => {
          const run = runs.find((r) => r.template_id === tpl.id && r.week_key === week.weekKey);
          // A run that exists but is hidden from this audience must not reappear as "pending".
          if (!run && (input.routineRuns ?? []).some((r) => r.template_id === tpl.id && r.week_key === week.weekKey)) return [];
          return [{
            id: run?.id ?? null,
            template_id: tpl.id,
            template_name: tpl.name,
            week_key: week.weekKey,
            status: run?.status ?? 'pending',
            step_states: run?.step_states ?? tpl.steps.map((s) => ({
              step_id: s.id, order: s.order, title: s.title, is_required: s.is_required,
              checked: false, checked_at: null, checked_by: null,
            })),
            history_12w: routineHistory(runs, tpl.id, week.weekKey),
            notes: run?.notes ?? '',
            performed_by: run?.performed_by ?? null,
            performed_by_name: name(run?.performed_by),
            completed_at: run?.completed_at ?? null,
          }];
        }),
        cycles: w.enabled_modules.cycle_matrix
          ? mine(input.cycles ?? []).filter((c) => c.is_active).map((c) => {
              const rows = entities.filter((e) => e.cycle_id === c.id).sort((a, b) => a.sort_order - b.sort_order);
              return {
                cycle_id: c.id,
                name: c.name,
                stages: c.stages,
                summary: computeCycleSummary(c.stages, rows),
                entities: rows.map((e) => ({
                  ...e,
                  current_stage_label: c.stages.find((s) => s.id === e.current_stage_id)?.label ?? null,
                  checked_by_name: name(e.checked_by),
                  owner_name: name(e.owner_id),
                })),
              };
            })
          : [],
      };
    });

  const ids = new Map(workstreams.map((w) => [w.id, w.name]));
  const deliverables = visible(input.deliverables)
    .filter((d) => ids.has(d.workstream_id) && !d.captured_in_snapshot_id)
    .map((d) => ({ ...d, workstream_name: ids.get(d.workstream_id)!, created_by_name: name(d.created_by) }));

  const count = (pick: (w: SnapshotWorkstream) => unknown[]) => workstreams.reduce((n, w) => n + pick(w).length, 0);
  const health = (value: string) => workstreams.filter((w) => w.health === value).length;

  return {
    schema_version: 1,
    week_key: week.weekKey,
    week_start: week.weekStart,
    week_end: week.weekEnd,
    captured_at: now.toISOString(),
    cutoff_at: now.toISOString(),
    summary_metrics: {
      workstreams_total: workstreams.length,
      on_track_count: health('on_track'),
      at_risk_count: health('at_risk'),
      blocked_count: health('blocked'),
      completed_tasks_count: count((w) => w.completed_tasks),
      active_tasks_count: count((w) => w.active_tasks),
      carry_over_tasks_count: count((w) => w.active_tasks.filter((t) => t.carry_over_count > 0)),
      open_issues_count: count((w) => w.open_issues),
      resolved_issues_count: count((w) => w.resolved_issues),
      routine_anomaly_count: count((w) => w.routine_runs.filter((r) => r.status === 'completed_with_issues')),
      deliverables_count: deliverables.length,
    },
    workstreams,
    deliverables,
  };
}
