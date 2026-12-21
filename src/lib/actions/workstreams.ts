'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  createIssueSchema,
  createTaskSchema,
  milestoneSchema,
  updateIssueSchema,
  updateMilestoneSchema,
  updateTaskSchema,
  updateWorkstreamSchema,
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

/**
 * With `id`: partial update of only the sent fields (no defaults injected). Without `id`: create with
 * defaults. Keeping the two schemas apart is what stops a status change from resetting visibility.
 */
function parseUpsert<C extends z.ZodType, U extends z.ZodType>(input: { id?: string }, create: C, update: U) {
  return input.id ? update.safeParse(input) : create.safeParse(input);
}

type UpsertInput<C extends z.ZodType, U extends z.ZodType> = (z.input<C> & { id?: undefined }) | z.input<U>;

export async function upsertMilestoneAction(
  input: UpsertInput<typeof milestoneSchema, typeof updateMilestoneSchema>,
): Promise<ActionResult<Id>> {
  const parsed = parseUpsert(input, milestoneSchema, updateMilestoneSchema);
  return parsed.success ? upsert('milestones', parsed.data as { id?: string }) : invalid(parsed.error);
}

/** Create or update a task. Moving to `backlog` stops carry-over; reopening clears capture (DB trigger). */
export async function upsertTaskAction(input: UpsertInput<typeof createTaskSchema, typeof updateTaskSchema>): Promise<ActionResult<Id>> {
  const parsed = parseUpsert(input, createTaskSchema, updateTaskSchema);
  return parsed.success ? upsert('tasks', parsed.data as { id?: string }) : invalid(parsed.error);
}

export async function upsertIssueAction(input: UpsertInput<typeof createIssueSchema, typeof updateIssueSchema>): Promise<ActionResult<Id>> {
  const parsed = parseUpsert(input, createIssueSchema, updateIssueSchema);
  return parsed.success ? upsert('issues', parsed.data as { id?: string }) : invalid(parsed.error);
}
