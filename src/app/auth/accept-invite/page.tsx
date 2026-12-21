import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { AcceptInviteCard, type AcceptInviteType } from '@/components/auth/accept-invite-card';

export const metadata: Metadata = { title: 'ยืนยันการเข้าร่วม', referrer: 'no-referrer' };

/** GET is inert: it only renders a button. The token is verified client-side on an explicit click (RF-1). */
export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash, type } = await searchParams;
  const validType: AcceptInviteType | null = type === 'invite' || type === 'recovery' ? type : null;
  const validToken = token_hash && /^[A-Za-z0-9_-]{8,256}$/.test(token_hash) ? token_hash : null;
  return (
    <AuthCard>
      <AcceptInviteCard tokenHash={validToken} type={validType} />
    </AuthCard>
  );
}
