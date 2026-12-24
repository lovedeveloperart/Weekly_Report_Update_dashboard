export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-[400px] p-8">
        <p className="page-title">Cadence</p>
        <p className="caption mb-6">ระบบติดตามงานรายสัปดาห์ (Invite-Only)</p>
        {children}
      </div>
    </main>
  );
}
