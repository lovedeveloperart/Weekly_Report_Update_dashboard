import { SignOutButton } from '@/components/auth/sign-out-button';

export default function NoAccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card max-w-[400px] p-8 text-center">
        <p className="leading-[1.65]">บัญชีนี้ยังไม่มีสิทธิ์ใช้งานหรือถูกปิดการใช้งาน กรุณาติดต่อ Admin</p>
        <div className="mt-4"><SignOutButton /></div>
      </div>
    </main>
  );
}
