import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TeamManagementPanel } from '@/components/settings/team-management-panel';

describe('Admin Settings Option A Zero-SMTP Link Copy', () => {
  it('displays one-time Teams/LINE copy link modal and contains zero SMTP/Email OTP controls', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ userId: 'u2', activationUrl: 'https://cadence.vercel.app/auth/accept-invite?token_hash=abc&type=invite' }),
    }));
    render(<TeamManagementPanel initialProfiles={[]} currentAdminId="u1" />);
    expect(screen.queryByText(/SMTP|Email OTP|Magic Link/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/อีเมล/i), { target: { value: 'manager@example.local' } });
    fireEvent.change(screen.getByLabelText(/ชื่อ-นามสกุล/i), { target: { value: 'Manager' } });
    fireEvent.click(screen.getByRole('button', { name: /สร้างลิงก์เชิญสมาชิกใหม่/i }));
    await waitFor(() => expect(screen.getByText(/\/auth\/accept-invite\?token_hash=abc/)).toBeTruthy());
  });
});
