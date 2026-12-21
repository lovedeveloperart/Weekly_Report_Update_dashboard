import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = { title: 'เข้าสู่ระบบ' };

const NOTICES: Record<string, string> = {
  inactive: 'บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อ Admin',
  signed_out: 'ออกจากระบบแล้ว',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <AuthCard>
      <LoginForm notice={reason ? NOTICES[reason] : undefined} />
    </AuthCard>
  );
}
