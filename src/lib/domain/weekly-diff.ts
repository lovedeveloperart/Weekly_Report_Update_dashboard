/**
 * Live (not yet published) weekly diff: done / fixed / still active / blocked-waiting.
 * Delta rule: only items not yet captured by a published snapshot (`captured_in_snapshot_id IS NULL`).
 * Backlog tasks and archived workstreams never appear (blueprint §1 invariants 1–3).
 */
interface DiffTask {
  id: string;
  workstream_id: string;
  status: string;
  captured_in_snapshot_id: string | null;
}
interface DiffIssue {
  id: string;
  workstream_id: string;
  status: string;
  captured_in_snapshot_id: string | null;
}
interface DiffRoutineRun {
  id: string;
  workstream_id: string;
  status: string;
}

export interface LiveDiffInput<T extends DiffTask = DiffTask, I extends DiffIssue = DiffIssue, R extends DiffRoutineRun = DiffRoutineRun> {
  workstreams: { id: string; status: string }[];
  tasks: T[];
  issues: I[];
  routineRuns: R[];
}

export interface WeeklyDiffResult<T, I, R> {
  completedTasks: T[];
  resolvedIssues: I[];
  activeTasks: T[];
  openIssues: I[];
  /** `completed_with_issues` runs, escalated into the Blockers column. */
  routineAnomalies: R[];
}

export function buildLiveWeeklyDiff<T extends DiffTask, I extends DiffIssue, R extends DiffRoutineRun>(
  input: LiveDiffInput<T, I, R>,
): WeeklyDiffResult<T, I, R> {
  const live = new Set(input.workstreams.filter((w) => w.status !== 'archived').map((w) => w.id));
  const tasks = input.tasks.filter((t) => live.has(t.workstream_id));
  const issues = input.issues.filter((i) => live.has(i.workstream_id));
  return {
    completedTasks: tasks.filter((t) => t.status === 'done' && t.captured_in_snapshot_id === null),
    resolvedIssues: issues.filter((i) => i.status === 'resolved' && i.captured_in_snapshot_id === null),
    activeTasks: tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'blocked'),
    openIssues: issues.filter((i) => i.status === 'open' || i.status === 'in_progress'),
    routineAnomalies: input.routineRuns.filter((r) => live.has(r.workstream_id) && r.status === 'completed_with_issues'),
  };
}
