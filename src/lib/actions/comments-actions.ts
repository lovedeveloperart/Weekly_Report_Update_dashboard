'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createCommentSchema, createDeliverableSchema, followupSchema } from '@/lib/validation/schemas';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

/**
 * Post a comment; when `followup` is given (leadership_visible comments only) also raise an Action Item
 * linked by source_comment_id. If the action item fails, the comment is removed again so the pair
 * never half-exists.
 */
export async function createCommentWithOptionalFollowupAction(input: {
  comment: z.input<typeof createCommentSchema>;
  followup?: z.input<typeof followupSchema>;
}): Promise<ActionResult<{ comment_id: string; action_item_id: string | null }>> {
  const comment = createCommentSchema.safeParse({ ...input.comment, is_followup_flag: Boolean(input.followup) });
  if (!comment.success) return invalid(comment.error);
  const followup = input.followup ? followupSchema.safeParse(input.followup) : null;
  if (followup && !followup.success) return invalid(followup.error);

  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data: created, error } = await s.supabase
    .from('comments')
    .insert({ ...comment.data, author_id: s.userId })
    .select('id')
    .single();
  if (error) return dbError(error);

  let actionItemId: string | null = null;
  if (followup?.success) {
    const { data: item, error: itemError } = await s.supabase
      .from('action_items')
      .insert({ ...followup.data, source_comment_id: created.id, created_by: s.userId, status: 'open' })
      .select('id')
      .single();
    if (itemError) {
      await s.supabase.from('comments').delete().eq('id', created.id);
      return dbError(itemError);
    }
    actionItemId = item.id;
  }
  revalidatePath('/', 'layout');
  return ok({ comment_id: created.id, action_item_id: actionItemId });
}

/** Close an Action Item; the DB trigger marks its source comment resolved. Admin/editor only (RLS). */
export async function resolveActionItemAction(input: { id: string }): Promise<ActionResult> {
  const parsed = z.object({ id: z.guid() }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.from('action_items').update({ status: 'done' }).eq('id', parsed.data.id).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  revalidatePath('/', 'layout');
  return ok(null);
}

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
