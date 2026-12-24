import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const state = vi.hoisted(() => ({
  user: null as null | { id: string },
  row: null as unknown,
  admin: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row }) }) }) }),
  }),
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminSupabaseClient: state.admin }));

import { AcceptInviteCard } from '@/components/auth/accept-invite-card';
import { POST as invitePOST } from '@/app/api/admin/users/invite/route';
import { POST as signedUrlPOST } from '@/app/api/deliverables/signed-urls/route';
import { activationUrl } from '@/lib/supabase/admin-guard';

const post = (body: unknown) => new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) });
const signBody = { source: 'deliverable', id: '00000000-0000-4000-8000-000000000099', paths: ['ws/file.webp'] };

beforeEach(() => {
  state.user = null;
  state.row = null;
  state.admin.mockReset();
});

describe('Option A Auth Anti-Prefetch (RF-1 / T-17) & API Authorization (T-08 / T-10)', () => {
  it('performs ZERO verifyOtp calls on render (RF-1)', () => {
    const verifySpy = vi.fn();
    render(<AcceptInviteCard tokenHash="tok_123" type="invite" verifyOtpFn={verifySpy} />);
    expect(screen.getByRole('button', { name: /ยืนยันการเข้าร่วมและตั้งรหัสผ่าน/ })).toBeTruthy();
    expect(verifySpy).not.toHaveBeenCalled();
  });

  it('rejects anonymous and non-admin callers before touching the service role (T-08)', async () => {
    const body = { email: 'ba@example.local', full_name: 'BA', role: 'editor', viewer_tier: null };
    expect((await invitePOST(post(body))).status).toBe(401);
    state.user = { id: 'u' };
    state.row = { role: 'editor', is_active: true };
    expect((await invitePOST(post(body))).status).toBe(403);
    state.row = { role: 'admin', is_active: false };
    expect((await invitePOST(post(body))).status).toBe(403);
    expect(state.admin).not.toHaveBeenCalled();
  });

  it('never signs a path the caller cannot see, or one outside the record (T-10)', async () => {
    expect((await signedUrlPOST(post(signBody))).status).toBe(401);
    state.user = { id: 'u' };
    const hidden = await signedUrlPOST(post(signBody));
    expect(hidden.status).toBe(404);
    expect(hidden.headers.get('Cache-Control')).toBe('private, no-store');
    state.row = { image_path: 'ws/other.webp', before_image_path: null };
    expect((await signedUrlPOST(post(signBody))).status).toBe(404);
    expect(state.admin).not.toHaveBeenCalled();
  });

  it('builds an app-hosted activation link, never a Supabase verify URL', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://cadence.example/';
    expect(activationUrl('a b', 'recovery')).toBe('https://cadence.example/auth/accept-invite?token_hash=a%20b&type=recovery');
  });
});
