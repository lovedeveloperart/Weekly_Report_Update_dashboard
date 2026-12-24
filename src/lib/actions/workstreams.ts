'use server';

import { z } from 'zod';
import { createIssueSchema, createTaskSchema, httpUrl, uuid } from '@/lib/validation/schemas';
import { onlySent, runAction, UserError, written } from './run';

const workstreamSchema = z.object({
  name: z.string().trim().min(1, 'กรุณาระบุชื่อ').max(120),
  description: z.string().trim().max(2000).optional(),
  health: z.enum(['on_track', 'at_risk', 'blocked']).optional(),
  status: z.enum(['active', 'maintenance', 'archived']).optional(),
  current_phase: z.string().trim().max(120).optional(),
  progress_percent: z.number().int().min(0).max(100).optional(),
  primary_link: httpUrl.optional(),
  sort_order: z.number().int().optional(),
  enabled_modules: z
    .object({ milestones: z.boolean(), issues: z.boolean(), weekly_routine: z.boolean(), cycle_matrix: z.boolean() })
    .optional(),
});

export async function createWorkstreamAction(input: z.input<typeof workstreamSchema>) {
  return runAction(async (supabase) => {
    const values = workstreamSchema.parse(input);
    const ascii = values.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const slug = `${ascii || 'workstream'}-${crypto.randomUUID().slice(0, 6)}`;
    written(await supabase.from('workstreams').insert({ ...values, slug }).select('id'));
    return { slug };
  });
}

export async function updateWorkstreamAction(id: string, input: Partial<z.input<typeof workstreamSchema>>) {
  return runAction(async (supabase) => {
    const values = workstreamSchema.partial().parse(input);
    written(await supabase.from('workstreams').update(onlySent(values, input)).eq('id', uuid.parse(id)).select('id'));
    return null;
  });
}

export async function archiveWorkstreamAction(id: string) {
  return runAction(async (supabase, userId) => {
    const { data } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
    if (data?.role !== 'admin') throw new UserError('เฉพาะ Admin เท่านั้นที่ Archive ได้');
    written(await supabase.from('workstreams').update({ status: 'archived' }).eq('id', uuid.parse(id)).select('id'));
    return null;
  });
}

const milestoneSchema = z.object({
  id: uuid.optional(),
  workstream_id: uuid,
  title: z.string().trim().min(1, 'กรุณาระบุชื่อ').max(200),
  description: z.string().trim().max(2000).optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(['planned', 'in_progress', 'completed']).optional(),
  visibility: z.enum(['team_internal', 'leadership_visible']).optional(),
});

export async function upsertMilestoneAction(input: z.input<typeof milestoneSchema>) {
  return runAction(async (supabase) => {
    const { id, ...values } = milestoneSchema.parse(input);
    written(
      id
        ? await supabase.from('milestones').update(values).eq('id', id).select('id')
        : await supabase.from('milestones').insert(values).select('id'),
    );
    return null;
  });
}

export async function upsertTaskAction(input: z.input<typeof createTaskSchema> | (Partial<z.input<typeof createTaskSchema>> & { id: string })) {
  return runAction(async (supabase) => {
    if (input.id) {
      const { id, ...values } = createTaskSchema.partial().parse(input);
      const sent = onlySent(values, input);
      written(await supabase.from('tasks').update(sent).eq('id', id!).select('id'));
    } else {
      const values = createTaskSchema.parse(input);
      written(await supabase.from('tasks').insert(values).select('id'));
    }
    return null;
  });
}

export async function upsertIssueAction(input: z.input<typeof createIssueSchema> | (Partial<z.input<typeof createIssueSchema>> & { id: string })) {
  return runAction(async (supabase) => {
    if (input.id) {
      const { id, ...values } = createIssueSchema.partial().parse(input);
      const sent = onlySent(values, input);
      written(await supabase.from('issues').update(sent).eq('id', id!).select('id'));
    } else {
      const values = createIssueSchema.parse(input);
      written(await supabase.from('issues').insert(values).select('id'));
    }
    return null;
  });
}
