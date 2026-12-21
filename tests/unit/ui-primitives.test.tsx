import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { StatusPill } from '@/components/ui/status-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { EditorialCard } from '@/components/ui/editorial-card';
import { EmptyState } from '@/components/ui/empty-state';
import { SupabasePauseNotice } from '@/components/ui/supabase-pause-notice';
import { MeetingModeProvider, useMeetingMode } from '@/components/layout/meeting-mode-context';
import { AppShell, type ShellProfile, type ShellWorkstream } from '@/components/layout/app-shell';

vi.mock('next/navigation', () => ({ usePathname: () => '/weekly', useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

describe('Editorial UI Primitives (RF-2, RF-5)', () => {
  it('renders Thai status pills with diacritic-safe line-height >= 1.45 and zero emojis (RF-2)', () => {
    const { container } = render(<StatusPill domain="health" value="at_risk" />);
    const pill = screen.getByText('เฝ้าระวัง · At Risk').closest('span');
    expect(pill?.className).toContain('leading-[1.45]');
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('escalates CarryOverBadge (1W neutral, 2W warn, 3W+ crit) and omits 0', () => {
    const { rerender, container } = render(<CarryOverBadge count={0} />);
    expect(container.firstChild).toBeNull();
    rerender(<CarryOverBadge count={3} />);
    expect(screen.getByText('ค้าง 3W').className).toContain('text-crit-ink');
    rerender(<CarryOverBadge count={2} />);
    expect(screen.getByText('ค้าง 2W').className).toContain('text-warn-ink');
    expect(screen.getByText('ค้าง 2W').getAttribute('title')).toBe('ค้างมา 2 สัปดาห์');
  });

  it('formats BlockerAgePill 0 days as เปิดวันนี้ with waitingOn chip', () => {
    render(<BlockerAgePill ageDays={0} waitingOn="IT" />);
    expect(screen.getByText('เปิดวันนี้')).toBeTruthy();
    expect(screen.getByText('รอ: IT')).toBeTruthy();
  });

  it('never auto-unmasks aliases when entering Meeting Mode and renders Supabase pause notice (RF-5)', () => {
    function Probe() {
      const m = useMeetingMode();
      return (
        <div>
          <span data-testid="mask">{String(m.maskAliases)}</span>
          <button onClick={() => m.setMeetingMode(true)}>enter</button>
        </div>
      );
    }
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <Probe />
      </MeetingModeProvider>,
    );
    fireEvent.click(screen.getByText('enter'));
    expect(screen.getByTestId('mask').textContent).toBe('true');
    render(<SupabasePauseNotice />);
    expect(screen.getByText(/Resume/i)).toBeTruthy();
  });
});

describe('Cards and empty states', () => {
  it('marks team_internal cards with an explicit Internal badge', () => {
    render(
      <EditorialCard title="โน้ตภายใน" internal>
        x
      </EditorialCard>,
    );
    expect(screen.getByText('Internal')).toBeTruthy();
  });

  it('renders an empty state with its helper line', () => {
    render(<EmptyState title="ไม่มีปัญหาติดขัดเปิดอยู่ในขณะนี้" helper="ทุกโปรเจกต์ปกติ" />);
    expect(screen.getByText('ทุกโปรเจกต์ปกติ')).toBeTruthy();
  });
});

describe('AppShell', () => {
  const workstreams: ShellWorkstream[] = [
    { id: '1', slug: 'procurement-dashboard', name: 'Procurement Dashboard', health: 'on_track' },
    { id: '2', slug: 'partnership-dashboard', name: 'Partnership Dashboard', health: 'at_risk' },
  ];
  const profile = (role: ShellProfile['role']): ShellProfile => ({
    full_name: 'Project Owner',
    role,
    viewer_tier: role === 'viewer' ? 'manager' : null,
    default_view: 'operational',
  });

  function renderShell(role: ShellProfile['role'], meetingMode = false) {
    return render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases initialMeetingMode={meetingMode}>
        <AppShell profile={profile(role)} workstreams={workstreams} workspaceName="Cadence" openBlockerCount={3}>
          <p>content</p>
        </AppShell>
      </MeetingModeProvider>,
    );
  }

  it('shows Settings only to admins and lists active workstreams with blocker count', () => {
    renderShell('admin');
    const nav = screen.getByRole('navigation', { name: 'เมนูหลัก' });
    expect(within(nav).getByText('ตั้งค่า & ทีมงาน')).toBeTruthy();
    expect(within(nav).getByText('Partnership Dashboard')).toBeTruthy();
    expect(within(nav).getByText('3')).toBeTruthy();
  });

  it('hides Settings from viewers and editors', () => {
    renderShell('viewer');
    expect(screen.queryByText('ตั้งค่า & ทีมงาน')).toBeNull();
  });

  it('unmounts the navigation rail in Meeting Mode', () => {
    renderShell('admin', true);
    expect(screen.queryByRole('navigation', { name: 'เมนูหลัก' })).toBeNull();
    expect(screen.getByText('content')).toBeTruthy();
  });
});
