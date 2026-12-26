import 'server-only';
import { toIsoWeekday } from '@/lib/domain/iso-week';
import type { ActionItemRow, CommentRow, SnapshotInternalNotesRow, WeeklySnapshotRow } from '@/types/database';
import type { createServerSupabaseClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createServerSupabaseClient>>;

/** Week list and open follow-ups shared by the Live and snapshot routes. RLS hides drafts from viewers. */
export async function loadWeeklyShell(supabase: Client) {
  const [snapshots, actions, settings] = await Promise.all([
    supabase.from('weekly_snapshots').select('id, week_key, status, published_at').order('week_key', { ascending: false }),
    supabase.from('action_items').select('*').eq('status', 'open').order('created_at'),
    supabase.from('workspace_settings').select('weekly_meeting_day').eq('id', 1).maybeSingle(),
  ]);
  if (snapshots.error) throw new Error(snapshots.error.message);
  const weeks = (snapshots.data ?? []) as Array<Pick<WeeklySnapshotRow, 'id' | 'week_key' | 'status' | 'published_at'>>;
  return {
    weeks,
    latestPublished: weeks.find((w) => w.status === 'published') ?? null,
    weekKeys: Object.fromEntries(weeks.map((w) => [w.id, w.week_key])),
    meetingDay: toIsoWeekday(settings.data?.weekly_meeting_day),
    actionItems: (actions.data ?? []) as ActionItemRow[],
  };
}

export async function loadSnapshot(supabase: Client, weekKey: string, includeInternal: boolean) {
  const { data } = await supabase.from('weekly_snapshots').select('*').eq('week_key', weekKey).maybeSingle();
  if (!data) return null;
  const snapshot = data as unknown as WeeklySnapshotRow;
  const [notes, comments] = await Promise.all([
    includeInternal
      ? supabase.from('snapshot_internal_notes').select('*').eq('snapshot_id', snapshot.id).maybeSingle()
      : null,
    supabase.from('comments').select('*').eq('target_type', 'snapshot').eq('target_id', snapshot.id).order('created_at'),
  ]);
  return {
    snapshot,
    internalNotes: (notes?.data ?? null) as unknown as SnapshotInternalNotesRow | null,
    comments: (comments.data ?? []) as CommentRow[],
  };
}
