import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// Route handlers run outside a Next.js request here: give them an empty cookie jar (no session).
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://127.0.0.1:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-key';
  process.env.NEXT_PUBLIC_APP_URL ??= 'http://localhost:3000';
});

describe('Option A Auth Anti-Prefetch (RF-1 / T-17) & API Authorization (T-08 / T-10)', () => {
  it('performs ZERO verifyOtp calls on GET /auth/accept-invite render (RF-1)', async () => {
    const { AcceptInviteCard } = await import('@/components/auth/accept-invite-card');
    const verifySpy = vi.fn();
    render(<AcceptInviteCard tokenHash="tok_123" type="invite" verifyOtpFn={verifySpy} />);
    expect(screen.getByRole('button', { name: /ยืนยันการเข้าร่วมและตั้งรหัสผ่าน/ })).toBeTruthy();
    expect(verifySpy).not.toHaveBeenCalled();
  });

  it('verifies only on the human click, strips the token from the URL, and enforces 12-char passwords (RF-1)', async () => {
    const { AcceptInviteCard } = await import('@/components/auth/accept-invite-card');
    const verifySpy = vi.fn().mockResolvedValue({ error: null });
    const updatePasswordSpy = vi.fn().mockResolvedValue({ error: null });
    const replaceState = vi.spyOn(window.history, 'replaceState');
    render(
      <AcceptInviteCard tokenHash="tok_123" type="invite" verifyOtpFn={verifySpy} updatePasswordFn={updatePasswordSpy} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /ยืนยันการเข้าร่วมและตั้งรหัสผ่าน/ }));
    await waitFor(() => expect(verifySpy).toHaveBeenCalledWith({ token_hash: 'tok_123', type: 'invite' }));
    expect(replaceState).toHaveBeenCalledWith({}, '', '/auth/accept-invite');

    fireEvent.change(await screen.findByLabelText('รหัสผ่านใหม่'), { target: { value: 'short11char' } });
    fireEvent.change(screen.getByLabelText('ยืนยันรหัสผ่าน'), { target: { value: 'short11char' } });
    fireEvent.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่าน' }));
    expect(updatePasswordSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('รหัสผ่านใหม่'), { target: { value: 'long-enough-password' } });
    fireEvent.change(screen.getByLabelText('ยืนยันรหัสผ่าน'), { target: { value: 'long-enough-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่าน' }));
    await waitFor(() => expect(updatePasswordSpy).toHaveBeenCalledWith('long-enough-password'));
    expect(verifySpy).toHaveBeenCalledTimes(1);
  });

  it('shows a clear message instead of a form when the link was already used', async () => {
    const { AcceptInviteCard } = await import('@/components/auth/accept-invite-card');
    const verifySpy = vi.fn().mockResolvedValue({ error: { message: 'Token has expired or is invalid' } });
    render(<AcceptInviteCard tokenHash="used" type="recovery" verifyOtpFn={verifySpy} />);
    fireEvent.click(screen.getByRole('button', { name: /ยืนยันการเข้าร่วมและตั้งรหัสผ่าน/ }));
    expect(await screen.findByText(/ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว/)).toBeTruthy();
    expect(screen.queryByLabelText('รหัสผ่านใหม่')).toBeNull();
  });

  it('rejects non-admin callers on POST /api/admin/users/invite with 401/403 (T-08)', async () => {
    const { POST: invitePOST } = await import('@/app/api/admin/users/invite/route');
    const req = new Request('http://localhost/api/admin/users/invite', {
      method: 'POST',
      body: JSON.stringify({ email: 'ba@example.local', full_name: 'BA', role: 'editor', viewer_tier: null }),
    });
    const res = await invitePOST(req);
    expect([401, 403]).toContain(res.status);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('returns 401/403/404 and Cache-Control: private, no-store on unauthorized signed-url path (T-10)', async () => {
    const { POST: signedUrlPOST } = await import('@/app/api/deliverables/signed-urls/route');
    const req = new Request('http://localhost/api/deliverables/signed-urls', {
      method: 'POST',
      body: JSON.stringify({ source: 'deliverable', id: '00000000-0000-0000-0000-000000000099', paths: ['ws/file.webp'] }),
    });
    const res = await signedUrlPOST(req);
    expect([401, 403, 404]).toContain(res.status);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
