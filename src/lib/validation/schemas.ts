/** Zod input schemas for server actions and API routes. The DB enforces the same rules again. */
import { z } from 'zod';

// Postgres uuid accepts any 8-4-4-4-12 hex value (seed and fixtures use non-RFC-versioned ids), so match that.
const uuid = z.guid();
const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .regex(/^https?:\/\//i, 'ต้องเป็นลิงก์ http:// หรือ https:// เท่านั้น');
const weekKey = z.string().regex(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const visibilitySchema = z.enum(['team_internal', 'leadership_visible']);
export const taskStatusSchema = z.enum(['backlog', 'todo', 'in_progress', 'blocked', 'done']);
export const issueStatusSchema = z.enum(['open', 'in_progress', 'resolved']);

export const passwordSchema = z.string().min(12, 'รหัสผ่านต้องมีอย่างน้อย 12 ตัวอักษร').max(128);

// Field sets WITHOUT defaults. Create schemas add defaults; update schemas use .partial() of these
// so an update never injects a default into a column the caller did not send.
const taskFields = z.object({
  workstream_id: uuid,
  milestone_id: uuid.nullish(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional(),
  status: taskStatusSchema,
  owner_id: uuid.nullish(),
  due_date: isoDate.nullish(),
  visibility: visibilitySchema,
});
export const createTaskSchema = taskFields.extend({
  status: taskStatusSchema.default('todo'),
  visibility: visibilitySchema.default('leadership_visible'),
});
export const updateTaskSchema = taskFields.partial().extend({ id: uuid, workstream_id: uuid });

const issueSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
const issueFields = z.object({
  workstream_id: uuid,
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional(),
  category: z.enum(['bug', 'data_quality', 'dependency', 'scope_change']),
  severity: issueSeveritySchema,
  waiting_on: z.string().trim().max(80).nullish(),
  status: issueStatusSchema,
  owner_id: uuid.nullish(),
  visibility: visibilitySchema,
  resolution_note: z.string().max(2000).nullish(),
});
export const createIssueSchema = issueFields.extend({
  severity: issueSeveritySchema.default('medium'),
  status: issueStatusSchema.default('open'),
  visibility: visibilitySchema.default('leadership_visible'),
});
export const updateIssueSchema = issueFields.partial().extend({ id: uuid, workstream_id: uuid });

export const createCommentSchema = z
  .object({
    target_type: z.enum(['snapshot', 'workstream', 'task', 'issue', 'deliverable']),
    target_id: uuid,
    body: z.string().trim().min(1).max(4000),
    visibility: visibilitySchema.default('leadership_visible'),
    is_followup_flag: z.boolean().default(false),
  })
  .refine((c) => !(c.is_followup_flag && c.visibility === 'team_internal'), {
    message: 'แท็กรายการติดตามได้เฉพาะคอมเมนต์ที่ผู้บริหารเห็นได้',
    path: ['is_followup_flag'],
  });

export const updateRoutineRunSchema = z
  .object({
    id: uuid,
    status: z.enum(['pending', 'completed', 'completed_with_issues', 'skipped']),
    notes: z.string().trim().max(2000).nullish(),
  })
  .refine((r) => !(r.status === 'completed_with_issues' || r.status === 'skipped') || (r.notes?.length ?? 0) >= 5, {
    message: 'กรุณาระบุหมายเหตุอย่างน้อย 5 ตัวอักษร',
    path: ['notes'],
  });

export const updateCycleEntitySchema = z
  .object({
    id: uuid,
    current_stage_id: z.string().regex(/^stage_\d+$/).optional(),
    reconciliation_status: z.enum(['not_checked', 'matched', 'mismatch']).optional(),
    variance_note: z.string().trim().max(2000).nullish(),
    display_name: z.string().trim().min(1).max(120).optional(),
    owner_id: uuid.nullish(),
    due_date: isoDate.nullish(),
    external_link: httpUrl.nullish(),
  })
  .refine((e) => e.reconciliation_status !== 'mismatch' || (e.variance_note?.length ?? 0) > 0, {
    message: 'ต้องระบุหมายเหตุเมื่อสถานะเป็น Mismatch',
    path: ['variance_note'],
  });

export const inviteUserSchema = z
  .object({
    email: z.email().trim().toLowerCase(),
    full_name: z.string().trim().min(1).max(120),
    role: z.enum(['admin', 'editor', 'viewer']),
    viewer_tier: z.enum(['manager', 'head_of_procurement']).nullish(),
  })
  .refine((u) => (u.role === 'viewer') === (u.viewer_tier != null), {
    message: 'Viewer ต้องเลือกระดับ (Manager / Head of Procurement) และบทบาทอื่นต้องไม่มีระดับ',
    path: ['viewer_tier'],
  });

export const editPublishedNotesSchema = z.object({
  snapshot_id: uuid,
  headline: z.string().trim().min(5).max(280).optional(),
  featured_deliverable_ids: z.array(uuid).max(12).optional(),
  internal_notes: z.string().max(8000).optional(),
});

export const prepareDraftSchema = z.object({ week_key: weekKey.optional() });
export const externalLinkSchema = httpUrl;

// ---- Server-action inputs (Task 7) ----
const enabledModulesSchema = z.object({
  milestones: z.boolean(),
  issues: z.boolean(),
  weekly_routine: z.boolean(),
  cycle_matrix: z.boolean(),
});

const workstreamFields = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000),
  status: z.enum(['active', 'maintenance']),
  health: z.enum(['on_track', 'at_risk', 'blocked']),
  current_phase: z.string().max(160),
  progress_percent: z.number().int().min(0).max(100),
  owner_id: uuid.nullish(),
  enabled_modules: enabledModulesSchema,
  primary_link: httpUrl.nullish(),
  sort_order: z.number().int(),
});
export const workstreamSchema = workstreamFields.partial({ enabled_modules: true, sort_order: true }).extend({
  description: z.string().max(2000).default(''),
  status: z.enum(['active', 'maintenance']).default('active'),
  health: z.enum(['on_track', 'at_risk', 'blocked']).default('on_track'),
  current_phase: z.string().max(160).default(''),
  progress_percent: z.number().int().min(0).max(100).default(0),
});
export const updateWorkstreamSchema = workstreamFields.partial().extend({ id: uuid });

const milestoneStatusSchema = z.enum(['planned', 'in_progress', 'completed']);
const milestoneFields = z.object({
  workstream_id: uuid,
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).nullish(),
  target_date: isoDate.nullish(),
  status: milestoneStatusSchema,
  manual_progress: z.boolean(),
  progress_percent: z.number().int().min(0).max(100),
  sort_order: z.number().int(),
  visibility: visibilitySchema,
});
export const milestoneSchema = milestoneFields.partial({ progress_percent: true, sort_order: true }).extend({
  status: milestoneStatusSchema.default('planned'),
  manual_progress: z.boolean().default(false),
  visibility: visibilitySchema.default('leadership_visible'),
});
export const updateMilestoneSchema = milestoneFields.partial().extend({ id: uuid, workstream_id: uuid });


export const routineStepToggleSchema = z.object({ id: uuid, step_id: z.string().min(1), checked: z.boolean() });

export const routineTemplateSchema = z.object({
  id: uuid,
  name: z.string().trim().min(1).max(160).optional(),
  is_active: z.boolean().optional(),
  steps: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9_]+$/).max(40),
        order: z.number().int().min(1),
        title: z.string().trim().min(1).max(200),
        is_required: z.boolean().default(true),
      }),
    )
    .min(1)
    .max(30)
    .optional(),
});

export const cloneCycleSchema = z.object({
  source_cycle_id: uuid,
  new_name: z.string().trim().min(1).max(80),
  deactivate_source: z.boolean().default(true),
});

export const followupSchema = z.object({
  title: z.string().trim().min(3).max(280),
  raised_by_label: z.string().trim().min(1).max(80),
  owner_id: uuid.nullish(),
  due_week: weekKey.nullish(),
  snapshot_id: uuid.nullish(),
  workstream_id: uuid.nullish(),
});

export const createDeliverableSchema = z
  .object({
    workstream_id: uuid,
    title: z.string().trim().min(1).max(160),
    caption: z.string().max(600).default(''),
    deliverable_type: z.enum(['screenshot', 'before_after', 'link']),
    image_path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|png)$/).nullish(),
    before_image_path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|png)$/).nullish(),
    external_url: httpUrl.nullish(),
    week_key: weekKey,
    is_featured: z.boolean().default(false),
    visibility: visibilitySchema.default('leadership_visible'),
  })
  .refine(
    (d) =>
      (d.deliverable_type === 'link' && !!d.external_url) ||
      (d.deliverable_type === 'screenshot' && !!d.image_path) ||
      (d.deliverable_type === 'before_after' && !!d.image_path && !!d.before_image_path),
    { message: 'ข้อมูลภาพหรือลิงก์ไม่ครบตามประเภทชิ้นงาน' },
  )
  .refine((d) => !d.image_path || d.image_path.startsWith(`${d.workstream_id}/`), {
    message: 'ไฟล์ภาพต้องอยู่ในโฟลเดอร์ของ Workstream เดียวกัน',
  });

export const workspaceSettingsSchema = z.object({
  workspace_name: z.string().trim().min(1).max(80).optional(),
  weekly_meeting_day: z.number().int().min(0).max(6).optional(),
  default_mask_aliases: z.boolean().optional(),
});

export const ownProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  default_view: z.enum(['operational', 'executive']).optional(),
});
