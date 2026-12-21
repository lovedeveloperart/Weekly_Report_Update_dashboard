import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/actions/settings', () => ({
  updateWorkspaceSettingsAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
  updateOwnProfileAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
}));

import { TeamManagementPanel } from '@/components/settings/team-management-panel';
import { WorkspaceSettingsForm } from '@/components/settings/workspace-settings-form';

afterEach(() => vi.unstubAllGlobals());

const admin = { id: 'u1', email: 'owner@example.local', full_name: 'Owner', role: 'admin', viewer_tier: null, default_view: 'operational', is_active: true } as const;
const viewer = { id: 'u3', email: 'm@example.local', full_name: 'Manager', role: 'viewer', viewer_tier: 'manager', default_view: 'operational', is_active: true } as const;

describe('Admin Settings Option A Zero-SMTP Link Copy', () => {
  it('displays one-time Teams/LINE copy link modal and contains zero SMTP/Email OTP controls', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ userId: 'u2', activationUrl: 'https://cadence.vercel.app/auth/accept-invite?token_hash=abc&type=invite' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<TeamManagementPanel initialProfiles={[]} currentAdminId="u1" />);
    expect(screen.queryByText(/SMTP|Email OTP|Magic Link/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/อีเมล/i), { target: { value: 'manager@example.local' } });
    fireEvent.change(screen.getByLabelText(/ชื่อ-นามสกุล/i), { target: { value: 'Manager' } });
    fireEvent.click(screen.getByRole('button', { name: /สร้างลิงก์เชิญสมาชิกใหม่/i }));
    await waitFor(() => expect(screen.getByText(/\/auth\/accept-invite\?token_hash=abc/)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/users/invite', expect.objectContaining({ method: 'POST' }));
  });

  it('cannot deactivate or demote the last active admin from the UI', () => {
    render(<TeamManagementPanel initialProfiles={[admin, viewer]} currentAdminId="u1" />);
    const row = screen.getByRole('row', { name: /Owner/ });
    expect((within(row).getByRole('checkbox', { name: /ใช้งานอยู่/ }) as HTMLInputElement).disabled).toBe(true);
    expect((within(row).getByLabelText('บทบาทของ Owner') as HTMLSelectElement).disabled).toBe(true);
    const vrow = screen.getByRole('row', { name: /Manager/ });
    expect((within(vrow).getByRole('checkbox', { name: /ใช้งานอยู่/ }) as HTMLInputElement).disabled).toBe(false);
  });
});

describe('Workspace settings', () => {
  it('shows the viewer landing policy as locked, not editable', () => {
    render(
      <WorkspaceSettingsForm
        settings={{ workspace_name: 'Cadence', weekly_meeting_day: 5, default_mask_aliases: true, viewer_default_landing: 'latest_published' }}
      />,
    );
    expect(screen.getByText(/Latest Published Snapshot/)).toBeTruthy();
    expect((screen.getByLabelText('วันประชุมประจำสัปดาห์') as HTMLSelectElement).value).toBe('5');
    expect(screen.queryByRole('combobox', { name: /landing/i })).toBeNull();
  });
});
