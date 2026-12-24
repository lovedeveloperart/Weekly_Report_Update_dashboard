import { z } from 'zod';

// Lenient UUID: seed rows use readable fixed ids that are not strict RFC variants.
export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'invalid id');
export const weekKey = z.string().regex(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/);
const visibility = z.enum(['team_internal', 'leadership_visible']);
const title = z.string().trim().min(1, 'กรุณาระบุชื่อ').max(200);
const text = z.string().trim().max(4000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
export const httpUrl = z.string().trim().url().regex(/^https?:\/\//i, 'ต้องขึ้นต้นด้วย http:// หรือ https://').nullable();

export const passwordSchema = z.string().min(12, 'รหัสผ่านต้องยาวอย่างน้อย 12 ตัวอักษร').max(128);

export const createTaskSchema = z.object({
  id: uuid.optional(),
  workstream_id: uuid,
  milestone_id: uuid.nullable().optional(),
  title,
  description: text.optional(),
  status: z.enum(['backlog', 'todo', 'in_progress', 'blocked', 'done']).default('todo'),
  owner_id: uuid.nullable().optional(),
  due_date: date.optional(),
  visibility: visibility.default('leadership_visible'),
});

export const createIssueSchema = z.object({
  id: uuid.optional(),
  workstream_id: uuid,
  title,
  description: text.optional(),
  category: z.enum(['bug', 'data_quality', 'dependency', 'scope_change']),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  status: z.enum(['open', 'in_progress', 'resolved']).default('open'),
  waiting_on: z.string().trim().max(120).optional(),
  resolution_note: text.optional(),
  owner_id: uuid.nullable().optional(),
  visibility: visibility.default('leadership_visible'),
});

export const createCommentSchema = z
  .object({
    target_type: z.enum(['weekly_snapshot', 'workstream', 'milestone', 'task', 'issue', 'deliverable', 'routine_run', 'cycle_entity']),
    target_id: uuid,
    body: z.string().trim().min(1).max(4000),
    visibility: visibility.default('leadership_visible'),
    is_followup_flag: z.boolean().default(false),
    workstream_id: uuid.nullable().optional(),
    snapshot_id: uuid.nullable().optional(),
  })
  .refine((c) => !(c.is_followup_flag && c.visibility === 'team_internal'), {
    message: 'คอมเมนต์ภายในทีมแท็กเป็นรายการติดตามไม่ได้',
    path: ['is_followup_flag'],
  });

export const updateRoutineRunSchema = z
  .object({
    id: uuid,
    status: z.enum(['pending', 'completed', 'completed_with_issues', 'skipped']),
    notes: text.optional(),
    step_states: z
      .array(z.object({
        step_id: z.string(), order: z.number(), title: z.string(), is_required: z.boolean(),
        checked: z.boolean(), checked_at: z.string().nullable(), checked_by: z.string().nullable(),
      }))
      .optional(),
  })
  .refine((r) => !['completed_with_issues', 'skipped'].includes(r.status) || (r.notes?.trim().length ?? 0) >= 5, {
    message: 'กรุณาบันทึกหมายเหตุอย่างน้อย 5 ตัวอักษร',
    path: ['notes'],
  });

export const updateCycleEntitySchema = z
  .object({
    id: uuid,
    current_stage_id: z.string().min(1).optional(),
    reconciliation_status: z.enum(['not_checked', 'matched', 'mismatch']).optional(),
    variance_note: z.string().trim().max(1000).nullable().optional(),
    due_date: date.optional(),
    external_link: httpUrl.optional(),
  })
  .refine((e) => e.reconciliation_status !== 'mismatch' || Boolean(e.variance_note?.trim()), {
    message: 'กรุณาระบุเหตุผลเมื่อ Mismatch (ห้ามระบุจำนวนเงิน)',
    path: ['variance_note'],
  });

export const inviteUserSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    full_name: z.string().trim().min(1).max(120),
    role: z.enum(['admin', 'editor', 'viewer']),
    viewer_tier: z.enum(['manager', 'head_of_procurement']).nullable(),
  })
  .refine((u) => (u.role === 'viewer') === (u.viewer_tier !== null), {
    message: 'viewer_tier ต้องระบุเฉพาะ role = viewer',
    path: ['viewer_tier'],
  });

export const editPublishedNotesSchema = z.object({
  snapshot_id: uuid,
  headline: z.string().trim().min(5, 'Headline ต้องยาวอย่างน้อย 5 ตัวอักษร').max(300).optional(),
  featured_deliverable_ids: z.array(uuid).optional(),
  notes: z.string().max(8000).optional(),
});
