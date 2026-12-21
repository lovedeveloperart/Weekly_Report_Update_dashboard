/**
 * Weekly Review view model built from snapshot-shaped payloads, for Live (live_weekly_preview) and
 * frozen snapshots alike, so both render through the same components.
 */
import type {
  SnapshotActiveTask,
  SnapshotCompletedTask,
  SnapshotDeliverable,
  SnapshotOpenIssue,
  SnapshotPayloadV1,
  SnapshotResolvedIssue,
  SnapshotRoutineRun,
  SnapshotWorkstream,
  ViewMode,
  Visibility,
} from '@/types/database';

type Tagged<T> = T & { visibility: Visibility };
export type ViewWorkstream = Omit<SnapshotWorkstream, 'milestones' | 'completed_tasks' | 'active_tasks' | 'open_issues' | 'resolved_issues' | 'routine_runs' | 'cycles'> & {
  [K in 'milestones' | 'completed_tasks' | 'active_tasks' | 'open_issues' | 'resolved_issues' | 'routine_runs' | 'cycles']: Tagged<SnapshotWorkstream[K][number]>[];
};
export type ViewPayload = Omit<SnapshotPayloadV1, 'workstreams' | 'deliverables'> & {
  workstreams: ViewWorkstream[];
  deliverables: Tagged<SnapshotDeliverable>[];
};

const LIST_KEYS = ['milestones', 'completed_tasks', 'active_tasks', 'open_issues', 'resolved_issues', 'routine_runs', 'cycles'] as const;
const tag = <T>(items: T[] | undefined, visibility: Visibility) => (items ?? []).map((i) => ({ ...i, visibility }));

/**
 * Leadership payload plus (for admin/editor) the separate internal payload. Every internal item is
 * tagged `team_internal`, so projectMeetingSafeView() and print can strip it reliably (RF-4).
 */
export function mergePayloads(leadership: SnapshotPayloadV1, internal: SnapshotPayloadV1 | null): ViewPayload {
  const internalById = new Map((internal?.workstreams ?? []).map((w) => [w.id, w]));
  const workstreams = leadership.workstreams.map((w) => {
    const iw = internalById.get(w.id);
    const out = { ...w } as unknown as ViewWorkstream;
    for (const key of LIST_KEYS) {
      (out[key] as unknown[]) = [...tag(w[key] as unknown[], 'leadership_visible'), ...tag(iw?.[key] as unknown[] | undefined, 'team_internal')];
    }
    return out;
  });
  return {
    ...leadership,
    workstreams,
    deliverables: [...tag(leadership.deliverables, 'leadership_visible'), ...tag(internal?.deliverables, 'team_internal')],
  };
}

export type DiffCompleted =
  | (Tagged<SnapshotCompletedTask> & { kind: 'task'; workstream_name: string })
  | (Tagged<SnapshotResolvedIssue> & { kind: 'issue'; workstream_name: string });
export type DiffActive = Tagged<SnapshotActiveTask> & { workstream_name: string };
export type DiffBlocker = Tagged<SnapshotOpenIssue> & { workstream_name: string };
export type DiffAnomaly = { id: string; workstream_name: string; week_key: string; notes: string | null; visibility?: Visibility };

export interface WeeklyDiff {
  completed: DiffCompleted[];
  activeTasks: DiffActive[];
  blockers: DiffBlocker[];
  routineAnomalies: DiffAnomaly[];
}

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/**
 * Executive: carried-over work (>=1W), high/critical or aged (>=7 days) blockers, all completions.
 * Operational: everything, active work sorted by carry-over, blockers by severity then age.
 * Routine anomalies (completed_with_issues) always escalate into the Blockers column.
 */
export function buildDiffFromPayload(payload: SnapshotPayloadV1 | ViewPayload, view: ViewMode): WeeklyDiff {
  const completed: DiffCompleted[] = [];
  let activeTasks: DiffActive[] = [];
  let blockers: DiffBlocker[] = [];
  const routineAnomalies: DiffAnomaly[] = [];
  const vis = (x: unknown): Visibility => ((x as { visibility?: Visibility }).visibility ?? 'leadership_visible');

  for (const w of payload.workstreams) {
    for (const t of w.completed_tasks) completed.push({ ...t, visibility: vis(t), kind: 'task', workstream_name: w.name });
    for (const i of w.resolved_issues) completed.push({ ...i, visibility: vis(i), kind: 'issue', workstream_name: w.name });
    for (const t of w.active_tasks) activeTasks.push({ ...t, visibility: vis(t), workstream_name: w.name });
    for (const i of w.open_issues) blockers.push({ ...i, visibility: vis(i), workstream_name: w.name });
    for (const r of w.routine_runs as SnapshotRoutineRun[]) {
      if (r.status === 'completed_with_issues') {
        routineAnomalies.push({ id: r.id ?? `${r.template_id}-${r.week_key}`, workstream_name: w.name, week_key: r.week_key, notes: r.notes, visibility: vis(r) });
      }
    }
  }

  activeTasks.sort((a, b) => b.carry_over_count - a.carry_over_count);
  blockers.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.age_days - a.age_days);
  if (view === 'executive') {
    activeTasks = activeTasks.filter((t) => t.carry_over_count >= 1);
    blockers = blockers.filter((b) => b.severity === 'critical' || b.severity === 'high' || b.age_days >= 7);
  }
  return { completed, activeTasks, blockers, routineAnomalies };
}
