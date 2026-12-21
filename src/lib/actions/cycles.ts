'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { cloneCycleSchema, updateCycleEntitySchema } from '@/lib/validation/schemas';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

/** Stage / reconciliation / note edits. last_checked_at and checked_by are stamped by the DB trigger. */
export async function updateCycleEntityAction(input: z.input<typeof updateCycleEntitySchema>): Promise<ActionResult> {
  const parsed = updateCycleEntitySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { id, ...patch } = parsed.data;
  const { data, error } = await s.supabase.from('cycle_entities').update(patch).eq('id', id).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  revalidatePath('/', 'layout');
  return ok(null);
}

/** "Start next quarter": copies the roster, resets every row to stage 1 / not_checked (atomic RPC). */
export async function cloneCycleAction(input: z.input<typeof cloneCycleSchema>): Promise<ActionResult<Record<string, unknown>>> {
  const parsed = cloneCycleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.rpc('clone_cycle', {
    p_source_cycle_id: parsed.data.source_cycle_id,
    p_new_name: parsed.data.new_name,
    p_deactivate_source: parsed.data.deactivate_source,
  });
  if (error) return dbError(error);
  revalidatePath('/', 'layout');
  return ok(data as Record<string, unknown>);
}
