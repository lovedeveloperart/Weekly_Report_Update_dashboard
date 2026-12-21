'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createDeliverableSchema } from '@/lib/validation/schemas';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

/** Deliverables are metadata rows; the redacted image is uploaded from the browser first (Storage RLS). */
export async function createDeliverableAction(
  input: z.input<typeof createDeliverableSchema>,
): Promise<ActionResult<{ id: string }>> {
  const parsed = createDeliverableSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.from('deliverables').insert({ ...parsed.data, created_by: s.userId }).select('id').single();
  if (error) return dbError(error);
  revalidatePath('/', 'layout');
  return ok(data);
}

/**
 * Delete a deliverable row and its images. Editors cannot delete captured items (RLS + Storage RLS);
 * admins can (emergency purge of an unredacted upload).
 */
export async function deleteDeliverableAction(input: { id: string }): Promise<ActionResult> {
  const parsed = z.object({ id: z.guid() }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data: row } = await s.supabase.from('deliverables').select('image_path, before_image_path').eq('id', parsed.data.id).maybeSingle();
  if (!row) return notAllowed;
  const { data, error } = await s.supabase.from('deliverables').delete().eq('id', parsed.data.id).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  const paths = [row.image_path, row.before_image_path].filter((p): p is string => Boolean(p));
  if (paths.length) await s.supabase.storage.from('deliverables').remove(paths);
  revalidatePath('/', 'layout');
  return ok(null);
}
