import { DeliverablesGallery, type GalleryItem } from '@/components/deliverables/deliverables-gallery';
import { loadRoster } from '@/lib/data/live';
import { requireProfile } from '@/lib/data/session';
import { NAV_LABELS } from '@/lib/domain/glossary';
import { getBangkokIsoWeek } from '@/lib/domain/iso-week';
import { signRowPaths } from '@/lib/supabase/signed-urls';

export default async function DeliverablesPage() {
  const { supabase, canEdit } = await requireProfile();
  const [rows, workstreams, roster] = await Promise.all([
    supabase.from('deliverables').select('*').order('created_at', { ascending: false }).limit(120),
    supabase.from('workstreams').select('id, name, status').order('sort_order'),
    loadRoster(supabase),
  ]);
  const deliverables = (rows.data ?? []).map((d) => ({
    ...d,
    workstream_name: workstreams.data?.find((w) => w.id === d.workstream_id)?.name ?? '',
    created_by_name: roster.find((m) => m.id === d.created_by)?.full_name ?? null,
  })) as GalleryItem[];

  return (
    <div className="space-y-4">
      <h1 className="page-title">{NAV_LABELS.deliverables.title}</h1>
      <DeliverablesGallery
        deliverables={deliverables}
        signedUrls={await signRowPaths(deliverables)}
        workstreams={(workstreams.data ?? []).filter((w) => w.status !== 'archived')}
        canEdit={canEdit}
        currentWeekKey={getBangkokIsoWeek().weekKey}
      />
    </div>
  );
}
