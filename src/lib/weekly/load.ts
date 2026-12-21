import 'server-only';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { loadRoster } from '@/lib/supabase/roster';
import { signPathsFromRlsRows } from '@/lib/supabase/signed-urls';
import { getBangkokIsoWeek, getSelectableDraftWeeks } from '@/lib/domain/iso-week';
import { mergePayloads, type ViewPayload } from '@/lib/domain/weekly-view';
import { isMeetingModeRequest } from '@/lib/meeting-mode-server';
import type { Profile, SnapshotPayloadV1, UserRole } from '@/types/database';
import type { BannerItem } from '@/components/weekly/followup-banner';
import type { WeekOption } from '@/components/weekly/week-selector';
import type { ControlsSnapshot } from '@/components/weekly/snapshot-draft-controls';

type Client = Awaited<ReturnType<typeof createServerSupabaseClient>>;

export async function loadWeeklyContext() {
  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const [{ data: profile }, { data: role }, roster, { data: snapshots }, { data: items }, { data: workstreams }] = await Promise.all([
    supabase.from('profiles').select('id, role, full_name, viewer_tier, default_view').eq('id', auth.user.id).single(),
    supabase.rpc('current_user_role'),
    loadRoster(supabase),
    // RLS: viewers only see published snapshots; drafts appear for admin/editor.
    supabase.from('weekly_snapshots').select('week_key, status, published_at').order('week_key', { ascending: false }).limit(60),
    supabase
      .from('action_items')
      .select('id, title, raised_by_label, status, due_week, workstream_id, weekly_snapshots(week_key)')
      .eq('status', 'open')
      .order('created_at'),
    supabase.from('workstreams').select('id, name'),
  ]);
  const wsName = Object.fromEntries((workstreams ?? []).map((w) => [w.id, w.name]));
  const actionItems: BannerItem[] = (items ?? []).map((a) => ({
    id: a.id,
    title: a.title,
    raised_by_label: a.raised_by_label,
    status: a.status,
    due_week: a.due_week,
    workstream_name: a.workstream_id ? (wsName[a.workstream_id] ?? null) : null,
    origin_week_key: (a.weekly_snapshots as { week_key: string } | null)?.week_key ?? null,
  }));
  const weeks = (snapshots ?? []) as (WeekOption & { published_at: string | null })[];
  const published = weeks.filter((w) => w.status === 'published');
  const liveWeekKey = getBangkokIsoWeek().weekKey;
  return {
    meeting: await isMeetingModeRequest(),
    supabase,
    role: role as UserRole,
    profile: profile as Pick<Profile, 'id' | 'role' | 'full_name' | 'viewer_tier' | 'default_view'>,
    roster,
    actionItems,
    weeks,
    latestPublished: published[0] ?? null,
    liveWeekKey,
    selectableDraftWeeks: getSelectableDraftWeeks(new Date(), published.map((w) => w.week_key)),
  };
}

function payloadPaths(p: ViewPayload) {
  return p.deliverables.flatMap((d) => [d.image_path, d.before_image_path]);
}

/** Live: same builder as publish (live_weekly_preview), leadership + internal for admin/editor. */
export async function loadLiveData(supabase: Client, meeting: boolean) {
  const { data, error } = await supabase.rpc('live_weekly_preview');
  if (error || !data) throw new Error('live preview failed');
  const raw = data as unknown as { leadership: SnapshotPayloadV1; internal: SnapshotPayloadV1 | null };
  // Meeting Mode: the internal part is never sent to the browser (not even inside the RSC payload).
  const payload = mergePayloads(raw.leadership, meeting ? null : raw.internal);
  // Payload rows were produced under the caller's role scope (internal only for admin/editor).
  return { payload, signedUrls: await signPathsFromRlsRows(payloadPaths(payload)) };
}

/** Draft or published snapshot by week key; null when RLS hides it (viewers never see drafts). */
export async function loadSnapshotData(supabase: Client, weekKey: string, role: UserRole, meeting: boolean) {
  const { data: snap } = await supabase
    .from('weekly_snapshots')
    .select('id, week_key, status, headline, featured_deliverable_ids, leadership_payload, published_at, updated_at')
    .eq('week_key', weekKey)
    .maybeSingle();
  if (!snap) return null;
  const team = (role === 'admin' || role === 'editor') && !meeting;
  const [{ data: notes }, { data: comments }] = await Promise.all([
    team
      ? supabase.from('snapshot_internal_notes').select('notes, internal_payload').eq('snapshot_id', snap.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('comments')
      .select('id, author_id, body, visibility, is_followup_flag, is_resolved, created_at')
      .eq('target_type', 'snapshot')
      .eq('target_id', snap.id)
      .order('created_at'),
  ]);
  const internal = notes?.internal_payload && Object.keys(notes.internal_payload as object).length ? (notes.internal_payload as unknown as SnapshotPayloadV1) : null;
  const payload = mergePayloads(snap.leadership_payload as unknown as SnapshotPayloadV1, internal);
  const snapshot: ControlsSnapshot = {
    id: snap.id,
    week_key: snap.week_key,
    status: snap.status as 'draft' | 'published',
    headline: snap.headline,
    featured_deliverable_ids: snap.featured_deliverable_ids ?? [],
    published_at: snap.published_at,
    updated_at: snap.updated_at,
    internal_notes: team ? (notes?.notes ?? null) : null,
  };
  // The snapshot (and its internal notes for team) were read with the caller's JWT.
  const visibleComments = (comments ?? []).filter((c) => !meeting || c.visibility !== 'team_internal');
  return { snapshot, payload, comments: visibleComments, signedUrls: await signPathsFromRlsRows(payloadPaths(payload)) };
}
