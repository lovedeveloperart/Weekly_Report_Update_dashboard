'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  milestoneSchema,
  updateWorkstreamSchema,
  upsertIssueSchema,
  upsertTaskSchema,
  workstreamSchema,
} from '@/lib/validation/schemas';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

type Id = { id: string };

function refresh() {
  revalidatePath('/', 'layout');
}

export async function createWorkstreamAction(input: z.input<typeof workstreamSchema>): Promise<ActionResult<Id>> {
  const parsed = workstreamSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.from('workstreams').insert(parsed.data).select('id').single();
  if (error) return dbError(error);
  refresh();
  return ok(data);
}

export async function updateWorkstreamAction(input: z.input<typeof updateWorkstreamSchema>): Promise<ActionResult<Id>> {
  const parsed = updateWorkstreamSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { id, ...patch } = parsed.data;
  const { data, error } = await s.supabase.from('workstreams').update(patch).eq('id', id).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  refresh();
  return ok({ id });
}

/** Admin only (RLS). Archived workstreams stop carrying over; past snapshots keep their frozen cards. */
export async function archiveWorkstreamAction(input: Id): Promise<ActionResult<Id>> {
  const parsed = z.object({ id: z.guid() }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.from('workstreams').update({ status: 'archived' }).eq('id', parsed.data.id).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  refresh();
  return ok(parsed.data);
}

async function upsert<T extends { id?: string }>(
  table: 'milestones' | 'tasks' | 'issues',
  values: T,
): Promise<ActionResult<Id>> {
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { id, ...rest } = values;
  if (id) {
    const { data, error } = await s.supabase.from(table).update(rest as never).eq('id', id).select('id');
    if (error) return dbError(error);
    if (!data?.length) return notAllowed;
    refresh();
    return ok({ id });
  }
  const { data, error } = await s.supabase.from(table).insert(rest as never).select('id').single();
  if (error) return dbError(error);
  refresh();
  return ok(data as Id);
}

export async function upsertMilestoneAction(input: z.input<typeof milestoneSchema>): Promise<ActionResult<Id>> {
  const parsed = milestoneSchema.safeParse(input);
  return parsed.success ? upsert('milestones', parsed.data) : invalid(parsed.error);
}

/** Create or update a task. Moving to `backlog` stops carry-over; reopening clears capture (DB trigger). */
export async function upsertTaskAction(input: z.input<typeof upsertTaskSchema>): Promise<ActionResult<Id>> {
  const parsed = upsertTaskSchema.safeParse(input);
  return parsed.success ? upsert('tasks', parsed.data) : invalid(parsed.error);
}

export async function upsertIssueAction(input: z.input<typeof upsertIssueSchema>): Promise<ActionResult<Id>> {
  const parsed = upsertIssueSchema.safeParse(input);
  return parsed.success ? upsert('issues', parsed.data) : invalid(parsed.error);
}
