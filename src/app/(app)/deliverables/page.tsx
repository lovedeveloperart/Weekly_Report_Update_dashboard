import type { Metadata } from 'next';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { signPathsFromRlsRows } from '@/lib/supabase/signed-urls';
import { loadRoster, rosterNames } from '@/lib/supabase/roster';
import { getBangkokIsoWeek } from '@/lib/domain/iso-week';
import { isMeetingModeRequest, leadershipOnly } from '@/lib/meeting-mode-server';
import { NAV_LABELS } from '@/lib/domain/glossary';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { DeliverablesGallery, type GalleryDeliverable } from '@/components/deliverables/deliverables-gallery';

export const metadata: Metadata = { title: 'Deliverables' };

/** Last 5 Bangkok weeks, newest first (deliverables are tagged to the week they prove). */
function recentWeeks(now = new Date()): string[] {
  return [0, 1, 2, 3, 4].map((n) => getBangkokIsoWeek(new Date(now.getTime() - n * 7 * 86_400_000)).weekKey);
}

export default async function DeliverablesPage() {
  const supabase = await createServerSupabaseClient();
  const [{ data: deliverables }, { data: workstreams }, { data: role }, roster] = await Promise.all([
    supabase
      .from('deliverables')
      .select('id, workstream_id, title, caption, deliverable_type, image_path, before_image_path, external_url, week_key, is_featured, visibility, captured_in_snapshot_id, created_by, created_at')
      .order('week_key', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300),
    supabase.from('workstreams').select('id, name').neq('status', 'archived').order('sort_order'),
    supabase.rpc('current_user_role'),
    loadRoster(supabase),
  ]);

  const rows = leadershipOnly(deliverables as GalleryDeliverable[], await isMeetingModeRequest());
  // Rows above were read with the caller's JWT, so RLS already authorized every path we sign here.
  const signedUrls = await signPathsFromRlsRows(rows.flatMap((d) => [d.image_path, d.before_image_path]));
  const weeks = recentWeeks();

  return (
    <>
      <PageHeader title={NAV_LABELS.deliverables.title} />
      <PageBody>
        <DeliverablesGallery
          deliverables={rows}
          signedUrls={signedUrls}
          workstreams={workstreams ?? []}
          creatorNames={rosterNames(roster)}
          canEdit={role === 'admin' || role === 'editor'}
          isAdmin={role === 'admin'}
          currentWeekKey={weeks[0]}
          weekOptions={weeks}
        />
      </PageBody>
    </>
  );
}
