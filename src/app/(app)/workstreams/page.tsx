import type { Metadata } from 'next';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { NAV_LABELS } from '@/lib/domain/glossary';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { WorkstreamList, type ListWorkstream } from '@/components/workstreams/workstream-list';

export const metadata: Metadata = { title: 'Workstreams' };

export default async function WorkstreamsPage() {
  const supabase = await createServerSupabaseClient();
  const [{ data: workstreams }, { data: tasks }, { data: issues }, { data: role }] = await Promise.all([
    supabase.from('workstreams').select('id, slug, name, description, status, health, current_phase, progress_percent, sort_order').order('sort_order'),
    supabase.from('tasks').select('workstream_id').in('status', ['todo', 'in_progress', 'blocked']),
    supabase.from('issues').select('workstream_id').in('status', ['open', 'in_progress']),
    supabase.rpc('current_user_role'),
  ]);
  const countBy = (rows: { workstream_id: string }[] | null) =>
    (rows ?? []).reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.workstream_id]: (acc[r.workstream_id] ?? 0) + 1 }), {});
  const taskCounts = countBy(tasks);
  const issueCounts = countBy(issues);
  const rows = (workstreams ?? []).map((w) => ({ ...w, active_tasks: taskCounts[w.id] ?? 0, open_issues: issueCounts[w.id] ?? 0 })) as ListWorkstream[];

  return (
    <>
      <PageHeader title={NAV_LABELS.workstreams.title} />
      <PageBody>
        <WorkstreamList workstreams={rows} canEdit={role === 'admin' || role === 'editor'} />
      </PageBody>
    </>
  );
}
