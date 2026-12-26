'use server';

import { z } from 'zod';
import { createCommentSchema, uuid } from '@/lib/validation/schemas';
import { runAction, written } from './run';

/** One database call, so a flagged comment and its action item are saved together or not at all. */
export async function createCommentWithOptionalFollowupAction(input: z.input<typeof createCommentSchema>) {
  return runAction(async (supabase) => {
    const comment = createCommentSchema.parse(input);
    const { error } = await supabase.rpc('create_comment_with_followup', {
      p_target_type: comment.target_type,
      p_target_id: comment.target_id,
      p_body: comment.body,
      p_visibility: comment.visibility,
      p_is_followup: comment.is_followup_flag,
      p_workstream_id: comment.workstream_id ?? undefined,
      p_snapshot_id: comment.snapshot_id ?? undefined,
    });
    if (error) throw error;
    return null;
  });
}

export async function resolveActionItemAction(id: string, done: boolean) {
  return runAction(async (supabase) => {
    written(await supabase.from('action_items').update({ status: done ? 'done' : 'open' }).eq('id', uuid.parse(id)).select('id'));
    return null;
  });
}
