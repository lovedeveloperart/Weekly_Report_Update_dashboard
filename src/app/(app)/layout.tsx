import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSupabaseUnavailable, timeoutSignal } from '@/lib/supabase/availability';
import { AppShell, type ShellWorkstream } from '@/components/layout/app-shell';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { SupabasePauseNotice } from '@/components/ui/supabase-pause-notice';
import { isMeetingModeRequest } from '@/lib/meeting-mode-server';
import type { Profile } from '@/types/database';

/** Authenticated frame: loads the caller's profile, nav workstreams and workspace settings (RLS-scoped). */
export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerSupabaseClient();

  let userId: string | null = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error && isSupabaseUnavailable(error)) return <SupabasePauseNotice />;
    userId = data.user?.id ?? null;
  } catch (err) {
    if (isSupabaseUnavailable(err)) return <SupabasePauseNotice />;
    throw err;
  }
  if (!userId) redirect('/login');

  const [profileRes, workstreamsRes, settingsRes, blockersRes] = await Promise.all([
    supabase.from('profiles').select('full_name, role, viewer_tier, default_view, is_active').eq('id', userId).abortSignal(timeoutSignal()).maybeSingle(),
    supabase
      .from('workstreams')
      .select('id, slug, name, health')
      .neq('status', 'archived')
      .order('sort_order')
      .abortSignal(timeoutSignal()),
    supabase.from('workspace_settings').select('workspace_name, default_mask_aliases').eq('id', 1).abortSignal(timeoutSignal()).maybeSingle(),
    supabase
      .from('issues')
      .select('id, workstreams!inner(status)', { count: 'exact', head: true })
      .in('status', ['open', 'in_progress'])
      .neq('workstreams.status', 'archived')
      .abortSignal(timeoutSignal()),
  ]);

  const firstError = [profileRes.error, workstreamsRes.error, settingsRes.error, blockersRes.error].find(Boolean);
  if (firstError && isSupabaseUnavailable(firstError)) return <SupabasePauseNotice />;
  if (firstError) throw new Error('Failed to load workspace');

  const profile = profileRes.data as Pick<Profile, 'full_name' | 'role' | 'viewer_tier' | 'default_view' | 'is_active'> | null;
  // Deactivated or profile-less accounts hold a valid session but have no data access (RLS); sign them out.
  if (!profile || !profile.is_active) redirect('/auth/sign-out?reason=inactive');

  return (
    <MeetingModeProvider
      defaultView={profile.default_view}
      defaultMaskAliases={settingsRes.data?.default_mask_aliases ?? true}
      initialMeetingMode={await isMeetingModeRequest()}
    >
      <AppShell
        profile={profile}
        workstreams={(workstreamsRes.data ?? []) as ShellWorkstream[]}
        workspaceName={settingsRes.data?.workspace_name ?? 'Cadence'}
        openBlockerCount={blockersRes.count ?? 0}
      >
        {children}
      </AppShell>
    </MeetingModeProvider>
  );
}
