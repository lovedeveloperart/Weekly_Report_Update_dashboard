import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { signPathsFromRlsRows } from '@/lib/supabase/signed-urls';
import { maskPayloadNames } from '@/lib/domain/alias-mask';
import type { SnapshotPayloadV1 } from '@/types/database';
import { PrintBriefLayout, type PrintMeta } from '@/components/weekly/print-brief-layout';
import { PrintToolbar } from '@/components/weekly/print-toolbar';
import type { BannerItem } from '@/components/weekly/followup-banner';

export const metadata: Metadata = { title: 'Weekly Brief (Print)' };

const WEEK_KEY_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

/**
 * /weekly/[weekKey]/print?view=executive|operational&maskAliases=true|false  (weekKey may be `live`).
 * Never reads snapshot_internal_notes or team_internal data, for any role. With maskAliases (the default)
 * real distributor names are stripped before rendering, so they are not in the HTML or the PDF text layer.
 */
export default async function PrintWeeklyBriefPage({
  params,
  searchParams,
}: {
  params: Promise<{ weekKey: string }>;
  searchParams: Promise<{ view?: string; maskAliases?: string }>;
}) {
  const [{ weekKey }, sp] = await Promise.all([params, searchParams]);
  const view = sp.view === 'operational' ? 'operational' : 'executive';
  const maskAliases = sp.maskAliases !== 'false';
  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/login');

  let payload: SnapshotPayloadV1;
  let meta: PrintMeta;
  if (weekKey === 'live') {
    const { data, error } = await supabase.rpc('live_weekly_preview');
    if (error || !data) redirect('/weekly');
    // Leadership part only — the internal part is discarded here even for admin/editor.
    payload = (data as unknown as { leadership: SnapshotPayloadV1 }).leadership;
    meta = { weekKey: payload.week_key, weekStart: payload.week_start, weekEnd: payload.week_end, status: 'live', headline: null, featuredIds: null };
  } else {
    if (!WEEK_KEY_RE.test(weekKey)) redirect('/weekly');
    // RLS: viewers only ever see published snapshots; a draft or unknown week returns nothing.
    const { data: snap } = await supabase
      .from('weekly_snapshots')
      .select('week_key, week_start, week_end, status, headline, featured_deliverable_ids, leadership_payload')
      .eq('week_key', weekKey)
      .maybeSingle();
    if (!snap) redirect('/weekly');
    payload = snap.leadership_payload as unknown as SnapshotPayloadV1;
    meta = {
      weekKey: snap.week_key,
      weekStart: snap.week_start,
      weekEnd: snap.week_end,
      status: snap.status as 'draft' | 'published',
      headline: snap.headline,
      featuredIds: snap.featured_deliverable_ids ?? [],
    };
  }
  if (maskAliases) payload = maskPayloadNames(payload);

  const [{ data: settings }, { data: items }, { data: workstreams }] = await Promise.all([
    supabase.from('workspace_settings').select('workspace_name').eq('id', 1).maybeSingle(),
    supabase.from('action_items').select('id, title, raised_by_label, status, due_week, workstream_id, weekly_snapshots(week_key)').eq('status', 'open').order('created_at'),
    supabase.from('workstreams').select('id, name'),
  ]);
  const wsName = Object.fromEntries((workstreams ?? []).map((w) => [w.id, w.name]));
  const openActionItems: BannerItem[] = (items ?? []).map((a) => ({
    id: a.id,
    title: a.title,
    raised_by_label: a.raised_by_label,
    status: a.status,
    due_week: a.due_week,
    workstream_name: a.workstream_id ? (wsName[a.workstream_id] ?? null) : null,
    origin_week_key: (a.weekly_snapshots as { week_key: string } | null)?.week_key ?? null,
  }));
  const signedUrls = await signPathsFromRlsRows(payload.deliverables.flatMap((d) => [d.image_path, d.before_image_path]));

  return (
    <div className="min-h-dvh bg-white">
      <PrintToolbar weekKey={weekKey} view={view} maskAliases={maskAliases} backHref={weekKey === 'live' ? '/weekly?mode=live' : `/weekly/${weekKey}`} />
      <PrintBriefLayout
        workspaceName={settings?.workspace_name ?? 'Cadence'}
        view={view}
        maskAliases={maskAliases}
        payload={payload}
        meta={meta}
        signedUrls={signedUrls}
        openActionItems={openActionItems}
        exportedAt={new Date().toISOString()}
      />
    </div>
  );
}
