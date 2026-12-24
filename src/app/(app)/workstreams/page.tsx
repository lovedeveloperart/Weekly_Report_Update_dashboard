import { WorkstreamList } from '@/components/workstreams/workstream-list';
import { requireProfile } from '@/lib/data/session';
import { NAV_LABELS } from '@/lib/domain/glossary';
import type { WorkstreamRow } from '@/types/database';

export default async function WorkstreamsPage() {
  const { supabase, canEdit } = await requireProfile();
  const { data, error } = await supabase.from('workstreams').select('*').order('sort_order');
  if (error) throw new Error(error.message);
  return (
    <div className="space-y-4">
      <h1 className="page-title">{NAV_LABELS.workstreams.title}</h1>
      <WorkstreamList workstreams={data as unknown as WorkstreamRow[]} canEdit={canEdit} />
    </div>
  );
}
