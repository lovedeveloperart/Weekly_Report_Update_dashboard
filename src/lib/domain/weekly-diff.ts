import type { IssueSeverity, SnapshotPayloadV1, SnapshotTask } from '@/types/database';
import { computeIssueAgeDays } from './iso-week';
import { buildLivePayload, type LiveDiffInput } from './live-payload';

export type { LiveDiffInput };

export type DiffTask = SnapshotTask & { workstream_name: string };

export interface DiffBlocker {
  id: string;
  kind: 'task' | 'issue';
  title: string;
  workstream_name: string;
  carry_over_count: number;
  severity?: IssueSeverity;
  waiting_on?: string;
  age_days?: number;
}

export interface RoutineAnomaly {
  id: string;
  workstream_name: string;
  week_key: string;
  notes: string;
}

export interface WeeklyDiffResult {
  completed: Array<Pick<DiffTask, 'id' | 'title' | 'workstream_name'>>;
  activeTasks: DiffTask[];
  blockers: DiffBlocker[];
  routineAnomalies: RoutineAnomaly[];
}

export function buildWeeklyDiff(payload: SnapshotPayloadV1): WeeklyDiffResult {
  const result: WeeklyDiffResult = { completed: [], activeTasks: [], blockers: [], routineAnomalies: [] };
  for (const w of payload.workstreams) {
    const workstream_name = w.name;
    result.completed.push(...w.completed_tasks.map((t) => ({ ...t, workstream_name })));
    result.completed.push(...w.resolved_issues.map((i) => ({ ...i, workstream_name })));
    for (const t of w.active_tasks) {
      if (t.status === 'blocked') {
        result.blockers.push({ id: t.id, kind: 'task', title: t.title, workstream_name, carry_over_count: t.carry_over_count });
      } else {
        result.activeTasks.push({ ...t, workstream_name });
      }
    }
    for (const i of w.open_issues) {
      result.blockers.push({
        id: i.id, kind: 'issue', title: i.title, workstream_name,
        carry_over_count: i.carry_over_count, severity: i.severity, waiting_on: i.waiting_on,
        age_days: i.age_days ?? computeIssueAgeDays(i.opened_at, new Date(payload.cutoff_at)),
      });
    }
    for (const r of w.routine_runs) {
      if (r.status === 'completed_with_issues') {
        result.routineAnomalies.push({ id: r.id ?? r.template_id, workstream_name, week_key: r.week_key, notes: r.notes });
      }
    }
  }
  return result;
}

export function buildLiveWeeklyDiff(input: LiveDiffInput): WeeklyDiffResult {
  return buildWeeklyDiff(buildLivePayload(input));
}
