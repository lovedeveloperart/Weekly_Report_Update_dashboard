'use server';

import { z } from 'zod';
import { editPublishedNotesSchema, uuid, weekKey } from '@/lib/validation/schemas';
import { runAction, written } from './run';

export async function prepareWeeklyDraftAction(week: string) {
  return runAction(async (supabase) => {
    const { data, error } = await supabase.rpc('prepare_weekly_draft', { p_week_key: weekKey.parse(week) });
    if (error) throw error;
    return data as { snapshot_id: string; week_key: string };
  });
}

export async function publishWeeklySnapshotAction(snapshotId: string) {
  return runAction(async (supabase) => {
    const { error } = await supabase.rpc('publish_weekly_snapshot', { p_snapshot_id: uuid.parse(snapshotId) });
    if (error) throw error;
    return null;
  });
}

/** Headline, featured picks and internal notes: the only editable parts, on drafts and published weeks. */
export async function updatePublishedNotesAction(input: z.input<typeof editPublishedNotesSchema>) {
  return runAction(async (supabase, userId) => {
    const { snapshot_id, headline, featured_deliverable_ids, notes } = editPublishedNotesSchema.parse(input);
    if (headline !== undefined || featured_deliverable_ids !== undefined) {
      written(await supabase.from('weekly_snapshots').update({ headline, featured_deliverable_ids }).eq('id', snapshot_id).select('id'));
    }
    if (notes !== undefined) {
      written(await supabase.from('snapshot_internal_notes').update({ notes, updated_by: userId }).eq('snapshot_id', snapshot_id).select('snapshot_id'));
    }
    return null;
  });
}
