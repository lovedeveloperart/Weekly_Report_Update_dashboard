import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import type { Profile } from '@/types/database';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { ChangePasswordForm, OwnProfileForm } from '@/components/settings/account-forms';
import { TotpMfaCard } from '@/components/settings/totp-mfa-card';

export const metadata: Metadata = { title: 'บัญชีของฉัน' };

/** Self-service account page for every role: name, default view, password, optional TOTP 2FA. */
export default async function AccountPage() {
  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/login');
  const { data } = await supabase.from('profiles').select('email, full_name, role, viewer_tier, default_view').eq('id', auth.user.id).single();
  const p = data as Pick<Profile, 'email' | 'full_name' | 'role' | 'viewer_tier' | 'default_view'>;
  const roleLabel = p.role === 'viewer' && p.viewer_tier ? STATUS_LABELS.viewerTier[p.viewer_tier] : STATUS_LABELS.role[p.role];

  return (
    <>
      <PageHeader title="บัญชีของฉัน · Account" />
      <PageBody>
        <div className="flex max-w-[820px] flex-col gap-5">
          <OwnProfileForm fullName={p.full_name} defaultView={p.default_view} email={p.email} roleLabel={roleLabel} />
          <ChangePasswordForm />
          <TotpMfaCard />
        </div>
      </PageBody>
    </>
  );
}
