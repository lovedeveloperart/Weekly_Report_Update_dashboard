import { AccountForms } from '@/components/settings/account-forms';
import { TotpMfaCard } from '@/components/settings/totp-mfa-card';
import { requireProfile } from '@/lib/data/session';

export default async function AccountPage() {
  const { profile } = await requireProfile();
  return (
    <div className="max-w-[560px] space-y-4">
      <h1 className="page-title">บัญชีของฉัน</h1>
      <AccountForms fullName={profile.full_name} defaultView={profile.default_view} />
      <TotpMfaCard />
    </div>
  );
}
