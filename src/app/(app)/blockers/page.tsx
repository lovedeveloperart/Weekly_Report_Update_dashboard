import { BlockersHubView } from '@/components/blockers/blockers-hub-view';
import { loadRoster } from '@/lib/data/live';
import { requireProfile } from '@/lib/data/session';
import { NAV_LABELS } from '@/lib/domain/glossary';
import type { ActionItemRow, IssueRow } from '@/types/database';

export default async function BlockersPage() {
  const { supabase, canEdit } = await requireProfile();
  const [actions, issues, workstreams, roster] = await Promise.all([
    supabase.from('action_items').select('*').eq('status', 'open').order('created_at'),
    supabase.from('issues').select('*').neq('status', 'resolved'),
    supabase.from('workstreams').select('id, name, slug').neq('status', 'archived'),
    loadRoster(supabase),
  ]);
  const ids = new Set(workstreams.data?.map((w) => w.id));
  return (
    <div className="space-y-4">
      <h1 className="page-title">{NAV_LABELS.blockers.title}</h1>
      <BlockersHubView
        actionItems={(actions.data ?? []) as ActionItemRow[]}
        issues={((issues.data ?? []) as IssueRow[]).filter((i) => ids.has(i.workstream_id))}
        workstreams={workstreams.data ?? []}
        roster={roster}
        canEdit={canEdit}
      />
    </div>
  );
}
