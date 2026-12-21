import type { Metadata } from 'next';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { loadRoster } from '@/lib/supabase/roster';
import { NAV_LABELS } from '@/lib/domain/glossary';
import { isMeetingModeRequest, leadershipOnly } from '@/lib/meeting-mode-server';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { BlockersHubView, type HubActionItem, type HubIssue } from '@/components/blockers/blockers-hub-view';

export const metadata: Metadata = { title: 'Blockers & Action Items' };

export default async function BlockersPage() {
  const supabase = await createServerSupabaseClient();
  const [{ data: actionItems }, { data: issues }, { data: workstreams }, { data: role }, roster] = await Promise.all([
    supabase
      .from('action_items')
      .select('id, title, raised_by_label, owner_id, due_week, status, workstream_id, snapshot_id, created_at, weekly_snapshots(week_key)')
      .order('created_at', { ascending: true })
      .limit(500),
    supabase
      .from('issues')
      .select('id, workstream_id, title, severity, status, waiting_on, opened_at, carry_over_count, visibility, owner_id, category, workstreams!inner(status)')
      .in('status', ['open', 'in_progress'])
      .neq('workstreams.status', 'archived'),
    supabase.from('workstreams').select('id, name, slug').neq('status', 'archived').order('sort_order'),
    supabase.rpc('current_user_role'),
    loadRoster(supabase),
  ]);

  const items = (actionItems ?? []).map(({ weekly_snapshots, ...a }) => ({
    ...a,
    origin_week_key: (weekly_snapshots as { week_key: string } | null)?.week_key ?? null,
  })) as HubActionItem[];
  // The embedded workstreams(status) column only filters out archived workstreams; drop it.
  const meeting = await isMeetingModeRequest();
  const blockers = leadershipOnly(issues, meeting).map((row) => {
    const { workstreams, ...issue } = row;
    void workstreams;
    return issue;
  }) as HubIssue[];

  return (
    <>
      <PageHeader title={NAV_LABELS.blockers.title} />
      <PageBody>
        <BlockersHubView
          actionItems={items}
          issues={blockers}
          workstreams={workstreams ?? []}
          roster={roster}
          canEdit={role === 'admin' || role === 'editor'}
        />
      </PageBody>
    </>
  );
}
