import { AcceptInviteCard } from '@/components/auth/accept-invite-card';
import { AuthFrame } from '@/components/auth/auth-frame';

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash, type } = await searchParams;
  const valid = token_hash && (type === 'invite' || type === 'recovery');
  return (
    <AuthFrame>
      {valid ? (
        <AcceptInviteCard tokenHash={token_hash} type={type} />
      ) : (
        <p className="leading-[1.65]">ลิงก์ไม่สมบูรณ์ กรุณาติดต่อ Admin เพื่อขอลิงก์ใหม่</p>
      )}
    </AuthFrame>
  );
}
