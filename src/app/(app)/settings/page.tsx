import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Download } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { NAV_LABELS } from '@/lib/domain/glossary';
import type { WorkspaceSettings } from '@/types/database';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EditorialCard } from '@/components/ui/editorial-card';
import { TeamManagementPanel, type TeamProfile } from '@/components/settings/team-management-panel';
import { WorkspaceSettingsForm } from '@/components/settings/workspace-settings-form';

export const metadata: Metadata = { title: 'Settings & Team' };

/** Admin-only console (middleware also guards it; RLS enforces it again). */
export default async function SettingsPage() {
  const supabase = await createServerSupabaseClient();
  const [{ data: auth }, { data: role }] = await Promise.all([supabase.auth.getUser(), supabase.rpc('current_user_role')]);
  if (!auth.user) redirect('/login');
  if (role !== 'admin') redirect('/weekly');

  const [{ data: settings }, { data: profiles }] = await Promise.all([
    supabase.from('workspace_settings').select('workspace_name, weekly_meeting_day, default_mask_aliases, viewer_default_landing').eq('id', 1).single(),
    supabase.from('profiles').select('id, email, full_name, role, viewer_tier, default_view, is_active').order('created_at'),
  ]);

  return (
    <>
      <PageHeader title={NAV_LABELS.settings.title} />
      <PageBody>
        <div className="flex max-w-[960px] flex-col gap-5">
          <WorkspaceSettingsForm settings={settings as Pick<WorkspaceSettings, 'workspace_name' | 'weekly_meeting_day' | 'default_mask_aliases' | 'viewer_default_landing'>} />
          <TeamManagementPanel initialProfiles={(profiles ?? []) as TeamProfile[]} currentAdminId={auth.user.id} />
          <EditorialCard eyebrow="Backup" title="สำรองข้อมูล (JSON Metadata)">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-[60ch] text-[13px] leading-[1.6] text-ink-secondary">
                ดาวน์โหลดข้อมูลทั้ง 15 ตารางเป็นไฟล์ JSON (ไม่รวมไฟล์ภาพ) เก็บไว้ในพื้นที่ของบริษัทเป็นระยะ
              </p>
              <a
                href="/api/admin/export-backup"
                className="inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-border-default bg-surface px-3.5 text-[13.5px] font-medium text-ink-primary hover:border-border-strong hover:bg-row-hover"
              >
                <Download size={15} strokeWidth={1.5} aria-hidden="true" /> Export Workspace JSON
              </a>
            </div>
          </EditorialCard>
        </div>
      </PageBody>
    </>
  );
}
