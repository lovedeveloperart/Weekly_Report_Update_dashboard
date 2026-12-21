'use server';

import { revalidatePath } from 'next/cache';
import { editPublishedNotesSchema, prepareDraftSchema } from '@/lib/validation/schemas';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

export type PreparedDraft = { snapshot_id: string; week_key: string; is_new: boolean };

/** Create or refresh the draft for the current or previous unpublished week (keeps typed text). */
export async function prepareWeeklyDraftAction(input: { week_key?: string }): Promise<ActionResult<PreparedDraft>> {
  const parsed = prepareDraftSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.rpc('prepare_weekly_draft', { p_week_key: parsed.data.week_key });
  if (error) return dbError(error);
  revalidatePath('/weekly', 'layout');
  return ok(data as unknown as PreparedDraft);
}

/** Freeze and publish a draft atomically (delta capture + carry-over happen inside the RPC). */
export async function publishWeeklySnapshotAction(input: { snapshot_id: string }): Promise<ActionResult<Record<string, unknown>>> {
  const parsed = editPublishedNotesSchema.pick({ snapshot_id: true }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.rpc('publish_weekly_snapshot', { p_snapshot_id: parsed.data.snapshot_id });
  if (error) return dbError(error);
  revalidatePath('/', 'layout');
  return ok(data as Record<string, unknown>);
}

/**
 * Editorial fields of a draft or published snapshot: headline, featured deliverables, internal notes.
 * DB triggers reject anything else on published snapshots.
 */
export async function updatePublishedNotesAction(input: {
  snapshot_id: string;
  headline?: string;
  featured_deliverable_ids?: string[];
  internal_notes?: string;
}): Promise<ActionResult> {
  const parsed = editPublishedNotesSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { snapshot_id, headline, featured_deliverable_ids, internal_notes } = parsed.data;

  if (headline !== undefined || featured_deliverable_ids !== undefined) {
    const patch: { headline?: string; featured_deliverable_ids?: string[] } = {};
    if (headline !== undefined) patch.headline = headline;
    if (featured_deliverable_ids !== undefined) patch.featured_deliverable_ids = featured_deliverable_ids;
    const { data, error } = await s.supabase.from('weekly_snapshots').update(patch).eq('id', snapshot_id).select('id');
    if (error) return dbError(error);
    if (!data?.length) return notAllowed;
  }
  if (internal_notes !== undefined) {
    const { data, error } = await s.supabase
      .from('snapshot_internal_notes')
      .update({ notes: internal_notes, updated_by: s.userId })
      .eq('snapshot_id', snapshot_id)
      .select('snapshot_id');
    if (error) return dbError(error);
    if (!data?.length) return notAllowed;
  }
  revalidatePath('/weekly', 'layout');
  return ok(null);
}
