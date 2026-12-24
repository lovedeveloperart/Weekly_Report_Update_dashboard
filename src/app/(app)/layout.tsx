import { AppShell } from '@/components/layout/app-shell';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { SupabasePauseNotice } from '@/components/ui/supabase-pause-notice';
import { requireProfile } from '@/lib/data/session';
import type { WorkstreamRow } from '@/types/database';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireProfile();
  const [settings, workstreams, blockers] = await Promise.all([
    supabase.from('workspace_settings').select('workspace_name, default_mask_aliases').eq('id', 1).maybeSingle(),
    supabase.from('workstreams').select('id, slug, name, health').in('status', ['active', 'maintenance']).order('sort_order'),
    supabase.from('issues').select('id', { count: 'exact', head: true }).neq('status', 'resolved'),
  ]);
  if (workstreams.error) return <SupabasePauseNotice />;

  return (
    <MeetingModeProvider defaultView={profile.default_view} defaultMaskAliases={settings.data?.default_mask_aliases ?? true}>
      <AppShell
        profile={profile}
        workstreams={workstreams.data as Array<Pick<WorkstreamRow, 'id' | 'slug' | 'name' | 'health'>>}
        workspaceName={settings.data?.workspace_name ?? 'Cadence'}
        openBlockerCount={blockers.count ?? 0}
      >
        {children}
      </AppShell>
    </MeetingModeProvider>
  );
}
