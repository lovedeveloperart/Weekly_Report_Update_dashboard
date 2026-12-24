import { redirect } from 'next/navigation';
import { TeamManagementPanel } from '@/components/settings/team-management-panel';
import { WorkspaceSettingsForm } from '@/components/settings/workspace-settings-form';
import { requireProfile } from '@/lib/data/session';
import { NAV_LABELS } from '@/lib/domain/glossary';
import type { ProfileRow } from '@/types/database';

export default async function SettingsPage() {
  const { supabase, profile } = await requireProfile();
  if (profile.role !== 'admin') redirect('/weekly');
  const [settings, profiles] = await Promise.all([
    supabase.from('workspace_settings').select('*').eq('id', 1).single(),
    supabase.from('profiles').select('*').order('created_at'),
  ]);
  return (
    <div className="max-w-[960px] space-y-4">
      <h1 className="page-title">{NAV_LABELS.settings.title}</h1>
      {settings.data ? <WorkspaceSettingsForm settings={settings.data} /> : null}
      <TeamManagementPanel initialProfiles={(profiles.data ?? []) as ProfileRow[]} currentAdminId={profile.id} />
    </div>
  );
}
