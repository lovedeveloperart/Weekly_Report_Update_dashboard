'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ownProfileSchema, workspaceSettingsSchema } from '@/lib/validation/schemas';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

/** Admin only (RLS). viewer_default_landing stays locked to 'latest_published' by a DB CHECK. */
export async function updateWorkspaceSettingsAction(input: z.input<typeof workspaceSettingsSchema>): Promise<ActionResult> {
  const parsed = workspaceSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase
    .from('workspace_settings')
    .update({ ...parsed.data, updated_by: s.userId })
    .eq('id', 1)
    .select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  revalidatePath('/', 'layout');
  return ok(null);
}

/** Any user may change their own display name and default view (DB guard blocks role/email changes). */
export async function updateOwnProfileAction(input: z.input<typeof ownProfileSchema>): Promise<ActionResult> {
  const parsed = ownProfileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.from('profiles').update(parsed.data).eq('id', s.userId).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  revalidatePath('/', 'layout');
  return ok(null);
}
