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

export const createTaskSchema = z.object({
  workstream_id: uuid,
  milestone_id: uuid.nullish(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional(),
  status: taskStatusSchema.default('todo'),
  owner_id: uuid.nullish(),
  due_date: isoDate.nullish(),
  visibility: visibilitySchema.default('leadership_visible'),
});

export const createIssueSchema = z.object({
  workstream_id: uuid,
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional(),
  category: z.enum(['bug', 'data_quality', 'dependency', 'scope_change']),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  waiting_on: z.string().trim().max(80).nullish(),
  status: issueStatusSchema.default('open'),
  owner_id: uuid.nullish(),
  visibility: visibilitySchema.default('leadership_visible'),
});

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
