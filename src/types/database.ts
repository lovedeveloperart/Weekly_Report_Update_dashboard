/**
 * Cadence domain types.
 * Row/Insert/Update shapes come from `supabase.generated.ts` (`npm run db:types`, never hand-edited),
 * so they always match the migrations. This file adds the canonical enum unions (the DB stores them as
 * CHECK-constrained text) and the frozen snapshot JSONB contract (db-rls-security-blueprint.md §3).
 */
import type { Database as GeneratedDatabase } from './supabase.generated';

export type Database = GeneratedDatabase;

type PublicSchema = GeneratedDatabase['public'];
export type TableName = keyof PublicSchema['Tables'];
export type Row<T extends TableName> = PublicSchema['Tables'][T]['Row'];
export type InsertRow<T extends TableName> = PublicSchema['Tables'][T]['Insert'];
export type UpdateRow<T extends TableName> = PublicSchema['Tables'][T]['Update'];

// ---- Canonical enums (workflows-and-seed-spec.md "Core Invariants" §4) ----
export type UserRole = 'admin' | 'editor' | 'viewer';
export type ViewerTier = 'manager' | 'head_of_procurement';
export type ViewMode = 'operational' | 'executive';
export type WorkstreamStatus = 'active' | 'maintenance' | 'archived';
export type WorkstreamHealth = 'on_track' | 'at_risk' | 'blocked';
export type MilestoneStatus = 'planned' | 'in_progress' | 'completed';
export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'blocked' | 'done';
export type IssueCategory = 'bug' | 'data_quality' | 'dependency' | 'scope_change';
export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IssueStatus = 'open' | 'in_progress' | 'resolved';
export type DeliverableType = 'screenshot' | 'before_after' | 'link';
export type RoutineRunStatus = 'pending' | 'completed' | 'completed_with_issues' | 'skipped';
export type ReconciliationStatus = 'not_checked' | 'matched' | 'mismatch';
export type SnapshotStatus = 'draft' | 'published';
export type ActionItemStatus = 'open' | 'done';
export type CommentTargetType = 'snapshot' | 'workstream' | 'task' | 'issue' | 'deliverable';
export type Visibility = 'team_internal' | 'leadership_visible';

export interface EnabledModules {
  milestones: boolean;
  issues: boolean;
  weekly_routine: boolean;
  cycle_matrix: boolean;
}

// ---- Table rows with enum columns narrowed ----
type Narrow<R, N> = Omit<R, keyof N> & N;

export type Profile = Narrow<Row<'profiles'>, { role: UserRole; viewer_tier: ViewerTier | null; default_view: ViewMode }>;
export type WorkspaceSettings = Narrow<Row<'workspace_settings'>, { viewer_default_landing: 'latest_published' }>;
export type Workstream = Narrow<
  Row<'workstreams'>,
  { status: WorkstreamStatus; health: WorkstreamHealth; enabled_modules: EnabledModules }
>;
export type Milestone = Narrow<Row<'milestones'>, { status: MilestoneStatus; visibility: Visibility }>;
export type Task = Narrow<Row<'tasks'>, { status: TaskStatus; visibility: Visibility }>;
export type Issue = Narrow<
  Row<'issues'>,
  { category: IssueCategory; severity: IssueSeverity; status: IssueStatus; visibility: Visibility }
>;
export type Deliverable = Narrow<Row<'deliverables'>, { deliverable_type: DeliverableType; visibility: Visibility }>;
export type RoutineTemplate = Narrow<Row<'routine_templates'>, { steps: RoutineTemplateStep[] }>;
export type RoutineRun = Narrow<
  Row<'routine_runs'>,
  { status: RoutineRunStatus; step_states: RoutineStepState[]; visibility: Visibility }
>;
export type CycleDefinition = Narrow<Row<'cycle_definitions'>, { stages: CycleStage[] }>;
export type CycleEntity = Narrow<
  Row<'cycle_entities'>,
  { reconciliation_status: ReconciliationStatus; visibility: Visibility }
>;
export type WeeklySnapshot = Narrow<
  Row<'weekly_snapshots'>,
  { status: SnapshotStatus; leadership_payload: SnapshotPayloadV1 | Record<string, never> }
>;
export type SnapshotInternalNotes = Narrow<
  Row<'snapshot_internal_notes'>,
  { internal_payload: SnapshotPayloadV1 | Record<string, never> }
>;
export type ActionItem = Narrow<Row<'action_items'>, { status: ActionItemStatus }>;
export type Comment = Narrow<Row<'comments'>, { target_type: CommentTargetType; visibility: Visibility }>;

/** `get_team_roster()` — display names without emails (safe for viewers). */
export interface TeamRosterMember {
  id: string;
  full_name: string;
  role: UserRole;
  viewer_tier: ViewerTier | null;
  is_active: boolean;
}

// ---- JSONB sub-shapes ----
export interface RoutineTemplateStep {
  id: string;
  order: number;
  title: string;
  is_required?: boolean;
}

export interface RoutineStepState {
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

// ---- Frozen snapshot payload, schema_version 1 (blueprint §3.1; internal_payload mirrors it) ----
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

export interface SnapshotMilestone {
  id: string;
  title: string;
  description: string | null;
  target_date: string | null;
  progress_percent: number;
  manual_progress: boolean;
  status: MilestoneStatus;
  sort_order: number;
}

export interface SnapshotCompletedTask {
  id: string;
  milestone_id: string | null;
  title: string;
  description: string | null;
  owner_id: string | null;
  owner_name: string | null;
  due_date: string | null;
  completed_at: string;
  carry_over_count: number;
}

export interface SnapshotActiveTask {
  id: string;
  milestone_id: string | null;
  title: string;
  description: string | null;
  status: Exclude<TaskStatus, 'backlog' | 'done'>;
  owner_id: string | null;
  owner_name: string | null;
  due_date: string | null;
  carry_over_count: number;
}

export interface SnapshotOpenIssue {
  id: string;
  title: string;
  description: string | null;
  category: IssueCategory;
  severity: IssueSeverity;
  waiting_on: string | null;
  status: Exclude<IssueStatus, 'resolved'>;
  owner_id: string | null;
  owner_name: string | null;
  opened_at: string;
  age_days: number;
  carry_over_count: number;
}

export interface SnapshotResolvedIssue {
  id: string;
  title: string;
  category: IssueCategory;
  severity: IssueSeverity;
  waiting_on: string | null;
  opened_at: string;
  resolved_at: string;
  resolution_note: string | null;
  carry_over_count: number;
}

export interface SnapshotRoutineRun {
  /** `null` for an untouched active template (virtual `pending` run). */
  id: string | null;
  template_id: string;
  template_name: string;
  week_key: string;
  status: RoutineRunStatus;
  step_states: RoutineStepState[];
  history_12w: { week_key: string; status: RoutineRunStatus | null }[];
  notes: string | null;
  performed_by: string | null;
  performed_by_name: string | null;
  completed_at: string | null;
}

export interface SnapshotCycleEntity {
  id: string;
  /** Real name. Must never reach the DOM, tooltips or print HTML while aliases are masked. */
  display_name: string;
  alias_code: string;
  current_stage_id: string;
  current_stage_label: string;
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

export interface SnapshotCycleSummary {
  total: number;
  matched: number;
  mismatch: number;
  not_checked: number;
  ready_for_head: number;
  ready_for_meeting: number;
  stage_counts: { stage_id: string; label: string; count: number }[];
}

export interface SnapshotCycle {
  cycle_id: string;
  name: string;
  stages: CycleStage[];
  summary: SnapshotCycleSummary;
  entities: SnapshotCycleEntity[];
}

export interface SnapshotWorkstream {
  id: string;
  slug: string;
  name: string;
  status: Exclude<WorkstreamStatus, 'archived'>;
  health: WorkstreamHealth;
  current_phase: string;
  progress_percent: number;
  owner_id: string | null;
  owner_name: string | null;
  enabled_modules: EnabledModules;
  primary_link: string | null;
  sort_order: number;
  milestones: SnapshotMilestone[];
  completed_tasks: SnapshotCompletedTask[];
  active_tasks: SnapshotActiveTask[];
  open_issues: SnapshotOpenIssue[];
  resolved_issues: SnapshotResolvedIssue[];
  routine_runs: SnapshotRoutineRun[];
  cycles: SnapshotCycle[];
}

export interface SnapshotDeliverable {
  id: string;
  workstream_id: string;
  workstream_name: string;
  title: string;
  caption: string | null;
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
