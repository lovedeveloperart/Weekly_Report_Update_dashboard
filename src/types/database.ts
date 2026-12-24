// Domain types. Table shapes come from the generated `database.gen.ts`
// (`supabase gen types typescript --local`); this file narrows the CHECK-constrained text
// columns to unions and describes the JSONB payloads.
import type { Database } from './database.gen';

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'blocked' | 'done';
export type WorkstreamStatus = 'active' | 'maintenance' | 'archived';
export type WorkstreamHealth = 'on_track' | 'at_risk' | 'blocked';
export type MilestoneStatus = 'planned' | 'in_progress' | 'completed';
export type IssueCategory = 'bug' | 'data_quality' | 'dependency' | 'scope_change';
export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IssueStatus = 'open' | 'in_progress' | 'resolved';
export type DeliverableType = 'screenshot' | 'before_after' | 'link';
export type RoutineRunStatus = 'pending' | 'completed' | 'completed_with_issues' | 'skipped';
export type ReconciliationStatus = 'not_checked' | 'matched' | 'mismatch';
export type SnapshotStatus = 'draft' | 'published';
export type ActionItemStatus = 'open' | 'done';
export type CommentTargetType =
  | 'weekly_snapshot'
  | 'workstream'
  | 'milestone'
  | 'task'
  | 'issue'
  | 'deliverable'
  | 'routine_run'
  | 'cycle_entity';
export type Visibility = 'team_internal' | 'leadership_visible';
export type UserRole = 'admin' | 'editor' | 'viewer';
export type ViewerTier = 'manager' | 'head_of_procurement';
export type ViewMode = 'executive' | 'operational';

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
type Narrow<T, U> = Omit<T, keyof U> & U;

export interface EnabledModules {
  milestones: boolean;
  issues: boolean;
  weekly_routine: boolean;
  cycle_matrix: boolean;
}

export interface RoutineStep {
  id: string;
  order: number;
  title: string;
  is_required: boolean;
}

export interface StepState {
  step_id: string;
  order: number;
  title: string;
  is_required: boolean;
  checked: boolean;
  checked_at: string | null;
  checked_by: string | null;
}

export interface CycleStage {
  id: string;
  order: number;
  label: string;
  short_label: string;
  counts_as_ready_for_head: boolean;
  is_terminal: boolean;
}

export type ProfileRow = Narrow<
  Row<'profiles'>,
  { role: UserRole; viewer_tier: ViewerTier | null; default_view: ViewMode }
>;
export type WorkspaceSettingsRow = Row<'workspace_settings'>;
export type WorkstreamRow = Narrow<
  Row<'workstreams'>,
  { status: WorkstreamStatus; health: WorkstreamHealth; enabled_modules: EnabledModules }
>;
export type MilestoneRow = Narrow<Row<'milestones'>, { status: MilestoneStatus; visibility: Visibility }>;
export type TaskRow = Narrow<Row<'tasks'>, { status: TaskStatus; visibility: Visibility }>;
export type IssueRow = Narrow<
  Row<'issues'>,
  { category: IssueCategory; severity: IssueSeverity; status: IssueStatus; visibility: Visibility }
>;
export type DeliverableRow = Narrow<
  Row<'deliverables'>,
  { deliverable_type: DeliverableType; visibility: Visibility }
>;
export type RoutineTemplateRow = Narrow<Row<'routine_templates'>, { steps: RoutineStep[] }>;
export type RoutineRunRow = Narrow<
  Row<'routine_runs'>,
  { status: RoutineRunStatus; step_states: StepState[]; visibility: Visibility }
>;
export type CycleDefinitionRow = Narrow<Row<'cycle_definitions'>, { stages: CycleStage[] }>;
export type CycleEntityRow = Narrow<
  Row<'cycle_entities'>,
  { reconciliation_status: ReconciliationStatus; visibility: Visibility }
>;
export type CommentRow = Narrow<
  Row<'comments'>,
  { target_type: CommentTargetType; visibility: Visibility }
>;
export type ActionItemRow = Narrow<Row<'action_items'>, { status: ActionItemStatus }>;
export type SnapshotInternalNotesRow = Narrow<
  Row<'snapshot_internal_notes'>,
  { internal_payload: SnapshotPayloadV1 | null }
>;
export type WeeklySnapshotRow = Narrow<
  Row<'weekly_snapshots'>,
  { status: SnapshotStatus; leadership_payload: SnapshotPayloadV1 }
>;

export interface TeamRosterMember {
  id: string;
  full_name: string;
  role: UserRole;
  viewer_tier: ViewerTier | null;
}

// ---- Snapshot JSONB contract (schema_version 1), mirrors _build_visibility_payload ----

export interface SnapshotMilestone {
  id: string;
  title: string;
  description: string;
  target_date: string | null;
  progress_percent: number;
  manual_progress: boolean;
  status: MilestoneStatus;
  sort_order: number;
}

export interface SnapshotTask {
  id: string;
  milestone_id: string | null;
  title: string;
  description: string;
  status?: TaskStatus;
  owner_id: string | null;
  owner_name: string | null;
  due_date: string | null;
  completed_at?: string | null;
  carry_over_count: number;
}

export interface SnapshotIssue {
  id: string;
  title: string;
  description?: string;
  category: IssueCategory;
  severity: IssueSeverity;
  waiting_on: string;
  status?: IssueStatus;
  owner_id?: string | null;
  owner_name?: string | null;
  opened_at: string;
  age_days?: number;
  resolved_at?: string | null;
  resolution_note?: string;
  carry_over_count: number;
}

export interface RoutineHistoryCell {
  week_key: string;
  /** `null` means no run existed that week, which is different from `pending`. */
  status: RoutineRunStatus | null;
}

export interface SnapshotRoutineRun {
  id: string | null;
  template_id: string;
  template_name: string;
  week_key: string;
  status: RoutineRunStatus;
  step_states: StepState[];
  history_12w: RoutineHistoryCell[];
  notes: string;
  performed_by: string | null;
  performed_by_name: string | null;
  completed_at: string | null;
}

export interface CycleSummary {
  total: number;
  matched: number;
  mismatch: number;
  not_checked: number;
  ready_for_head: number;
  ready_for_meeting: number;
  stage_counts: Array<{ stage_id: string; label: string; count: number }>;
}

export interface SnapshotCycleEntity {
  id: string;
  display_name: string;
  alias_code: string;
  current_stage_id: string;
  current_stage_label: string | null;
  reconciliation_status: ReconciliationStatus;
  last_checked_at: string | null;
  checked_by: string | null;
  checked_by_name: string | null;
  variance_note: string | null;
  owner_id: string | null;
  owner_name: string | null;
  due_date: string | null;
  external_link: string | null;
  sort_order: number;
}

export interface SnapshotCycle {
  cycle_id: string;
  name: string;
  stages: CycleStage[];
  summary: CycleSummary;
  entities: SnapshotCycleEntity[];
}

export interface SnapshotWorkstream {
  id: string;
  slug: string;
  name: string;
  status: WorkstreamStatus;
  health: WorkstreamHealth;
  current_phase: string;
  progress_percent: number;
  owner_id: string | null;
  owner_name: string | null;
  enabled_modules: EnabledModules;
  primary_link: string | null;
  sort_order: number;
  milestones: SnapshotMilestone[];
  completed_tasks: SnapshotTask[];
  active_tasks: SnapshotTask[];
  open_issues: SnapshotIssue[];
  resolved_issues: SnapshotIssue[];
  routine_runs: SnapshotRoutineRun[];
  cycles: SnapshotCycle[];
}

export interface SnapshotDeliverable {
  id: string;
  workstream_id: string;
  workstream_name: string;
  title: string;
  caption: string;
  deliverable_type: DeliverableType;
  image_path: string | null;
  before_image_path: string | null;
  external_url: string | null;
  week_key: string;
  is_featured: boolean;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface SnapshotSummaryMetrics {
  workstreams_total: number;
  on_track_count: number;
  at_risk_count: number;
  blocked_count: number;
  completed_tasks_count: number;
  active_tasks_count: number;
  carry_over_tasks_count: number;
  open_issues_count: number;
  resolved_issues_count: number;
  routine_anomaly_count: number;
  deliverables_count: number;
}

export interface SnapshotPayloadV1 {
  schema_version: 1;
  week_key: string;
  week_start: string;
  week_end: string;
  captured_at: string;
  cutoff_at: string;
  summary_metrics: SnapshotSummaryMetrics;
  workstreams: SnapshotWorkstream[];
  deliverables: SnapshotDeliverable[];
}
