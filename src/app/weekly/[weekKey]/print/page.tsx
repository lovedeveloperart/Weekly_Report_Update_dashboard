import { redirect } from 'next/navigation';
import { PrintBriefLayout, type PrintBriefProps } from '@/components/weekly/print-brief-layout';
import { PrintToolbar } from '@/components/weekly/print-toolbar';
import { loadLiveInput } from '@/lib/data/live';
import { requireProfile } from '@/lib/data/session';
import { loadSnapshot, loadWeeklyShell } from '@/lib/data/weekly';
import { buildLivePayload } from '@/lib/domain/live-payload';
import { maskDistributorNames } from '@/lib/domain/mask-payload';
import { signRowPaths } from '@/lib/supabase/signed-urls';
import { weekKey as weekKeySchema } from '@/lib/validation/schemas';

export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ weekKey: string }>;
  searchParams: Promise<{ view?: string; maskAliases?: string }>;
}) {
  const [{ weekKey }, query] = await Promise.all([params, searchParams]);
  if (weekKey !== 'live' && !weekKeySchema.safeParse(weekKey).success) redirect('/weekly');
  const view = query.view === 'operational' ? 'operational' : 'executive';
  // Masked unless explicitly switched off: a forwarded PDF is the riskiest surface.
  const maskAliases = query.maskAliases !== 'false';
  const { supabase, canEdit } = await requireProfile();
  const [shell, settings] = await Promise.all([
    loadWeeklyShell(supabase),
    supabase.from('workspace_settings').select('workspace_name').eq('id', 1).maybeSingle(),
  ]);

  // Internal notes and team_internal rows are never read for this route, whoever prints it.
  let snapshot: PrintBriefProps['snapshot'];
  if (weekKey === 'live') {
    const live = buildLivePayload(await loadLiveInput(supabase, false));
    snapshot = {
      week_key: live.week_key, week_start: live.week_start, week_end: live.week_end, status: 'live',
      headline: 'ความคืบหน้าปัจจุบัน (ยังไม่ปิดรอบสรุป)', featured_deliverable_ids: [], leadership_payload: live,
    };
  } else {
    const found = await loadSnapshot(supabase, weekKey, false);
    if (!found || (!canEdit && found.snapshot.status !== 'published')) redirect('/weekly');
    const s = found.snapshot;
    snapshot = {
      week_key: s.week_key, week_start: s.week_start, week_end: s.week_end, status: s.status,
      headline: s.headline, featured_deliverable_ids: s.featured_deliverable_ids, leadership_payload: s.leadership_payload,
    };
  }

  const signedUrls = await signRowPaths(snapshot.leadership_payload.deliverables);
  let actionItems = shell.actionItems;
  if (maskAliases) {
    const payload = snapshot.leadership_payload;
    snapshot = maskDistributorNames(snapshot, payload);
    actionItems = maskDistributorNames(actionItems, payload);
  }

  return (
    <>
      <PrintToolbar weekKey={weekKey} view={view} maskAliases={maskAliases} />
      <PrintBriefLayout
        workspaceName={settings.data?.workspace_name ?? 'Cadence'}
        view={view}
        maskAliases={maskAliases}
        snapshot={snapshot}
        signedUrls={signedUrls}
        openActionItems={actionItems}
      />
    </>
  );
}
