'use server';

import { z } from 'zod';
import { createCommentSchema, uuid } from '@/lib/validation/schemas';
import { runAction, UserError, written } from './run';

export async function createCommentWithOptionalFollowupAction(input: z.input<typeof createCommentSchema>) {
  return runAction(async (supabase, userId) => {
    const { workstream_id, snapshot_id, ...comment } = createCommentSchema.parse(input);
    const { data: profile } = await supabase.from('profiles').select('full_name, role, viewer_tier').eq('id', userId).maybeSingle();
    if (!profile) throw new UserError('บัญชีนี้ไม่มีสิทธิ์ใช้งาน');

    const created = written(
      await supabase
        .from('comments')
        .insert({ ...comment, visibility: profile.role === 'viewer' ? 'leadership_visible' : comment.visibility, author_id: userId })
        .select('id'),
    );

    if (comment.is_followup_flag) {
      const label =
        profile.viewer_tier === 'head_of_procurement' ? 'Head of Procurement'
        : profile.viewer_tier === 'manager' ? 'Manager'
        : profile.full_name;
      const { error } = await supabase.from('action_items').insert({
        title: comment.body.slice(0, 200),
        raised_by_label: label,
        created_by: userId,
        source_comment_id: created.id,
        workstream_id: workstream_id ?? null,
        snapshot_id: snapshot_id ?? null,
        status: 'open',
      });
      if (error) {
        // Keep the two writes consistent: a flagged comment without its action item would mislead.
        await supabase.from('comments').delete().eq('id', created.id);
        throw error;
      }
    }
    return null;
  });
}

export async function resolveActionItemAction(id: string, done: boolean) {
  return runAction(async (supabase) => {
    written(await supabase.from('action_items').update({ status: done ? 'done' : 'open' }).eq('id', uuid.parse(id)).select('id'));
    return null;
  });
}
