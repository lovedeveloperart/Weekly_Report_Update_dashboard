import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppShell } from '@/components/layout/app-shell';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { WorkstreamList } from '@/components/workstreams/workstream-list';

vi.mock('next/navigation', () => ({
  usePathname: () => '/weekly',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const updateWorkstreamMock = vi.fn().mockResolvedValue({ ok: true, data: null });
vi.mock('@/lib/actions/workstreams', () => ({
  createWorkstreamAction: vi.fn(),
  updateWorkstreamAction: (...args: unknown[]) => updateWorkstreamMock(...args),
}));

describe('AppShell Responsive Icon Rail & Meeting Mode Veil', () => {
  it('applies 64px rail at lg (1024-1279px) and full rail at xl, and unmounts chrome in Meeting Mode', () => {
    const { container } = render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true} initialMeetingMode={false}>
        <AppShell
          workspaceName="Cadence"
          openBlockerCount={2}
          profile={{ full_name: 'Peerapon A', role: 'admin', viewer_tier: null, default_view: 'operational' }}
          workstreams={[{ id: 'w1', slug: 'procurement', name: 'Procurement', health: 'on_track' }]}
        >
          <div>Content</div>
        </AppShell>
      </MeetingModeProvider>,
    );

    const nav = container.querySelector('#cadence-sidebar');
    expect(nav?.className).toContain('lg:w-[var(--rail-collapsed)]');
    expect(nav?.className).toContain('xl:w-[var(--rail-width)]');
    expect(screen.getByText('2')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Meeting Mode' })[0]);
    expect(container.querySelector('#cadence-sidebar')).toBeNull();
  });
});

describe('WorkstreamList Drag-and-Drop Reorder with Accessible Buttons', () => {
  beforeEach(() => {
    updateWorkstreamMock.mockClear();
  });

  const sample = [
    { id: 'w1', slug: 'a', name: 'Alpha', status: 'active', health: 'on_track', current_phase: 'P1', progress_percent: 40, sort_order: 1, description: '' },
    { id: 'w2', slug: 'b', name: 'Beta', status: 'active', health: 'at_risk', current_phase: 'P2', progress_percent: 70, sort_order: 2, description: '' },
  ] as any;

  it('keeps Up/Down buttons and reorders via drag-and-drop', () => {
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <WorkstreamList workstreams={sample} canEdit={true} />
      </MeetingModeProvider>,
    );

    expect(screen.getByRole('button', { name: 'เลื่อน Alpha ขึ้น' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'เลื่อน Beta ลง' })).toBeTruthy();

    const items = screen.getAllByRole('listitem');
    expect(items[0].getAttribute('draggable')).toBe('true');

    const dataTransfer = {
      effectAllowed: '',
      dropEffect: '',
      setData: vi.fn(),
      getData: () => '0',
    };
    fireEvent.dragStart(items[0], { dataTransfer });
    fireEvent.dragOver(items[1], { dataTransfer });
    fireEvent.drop(items[1], { dataTransfer });

    expect(updateWorkstreamMock).toHaveBeenCalledWith('w2', { sort_order: 1 });
  });
});
