import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import type { ReactNode } from 'react';

const upsertIssueAction = vi.fn().mockResolvedValue({ ok: true, data: { id: 'i1' } });
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/lib/actions/workstreams', () => ({
  upsertTaskAction: vi.fn().mockResolvedValue({ ok: true, data: { id: 't' } }),
  upsertMilestoneAction: vi.fn().mockResolvedValue({ ok: true, data: { id: 'm' } }),
  upsertIssueAction: (...a: unknown[]) => upsertIssueAction(...a),
}));

import { MilestonesTasksTab } from '@/components/workstreams/milestones-tasks-tab';
import { IssuesBlockersTab } from '@/components/workstreams/issues-blockers-tab';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

const wrap = (ui: ReactNode, meeting = false) => (
  <MeetingModeProvider defaultView="operational" defaultMaskAliases initialMeetingMode={meeting}>
    {ui}
  </MeetingModeProvider>
);

beforeEach(() => upsertIssueAction.mockClear());

const tasks = [
  { id: 't1', title: 'Active PO Task', status: 'in_progress', carry_over_count: 2, visibility: 'leadership_visible' },
  { id: 't2', title: 'Future Lead Time Roadmap', status: 'backlog', carry_over_count: 3, visibility: 'leadership_visible' },
  { id: 't3', title: 'SECRET internal task', status: 'todo', carry_over_count: 0, visibility: 'team_internal' },
] as never[];

describe('Workstreams Milestones, Backlog Split & Issues', () => {
  it('separates Backlog into its own section with 0 carry-over badges and 1-click promote to todo', () => {
    const promoteSpy = vi.fn();
    render(wrap(<MilestonesTasksTab workstreamId="w" milestones={[]} roster={[]} tasks={tasks} canEdit={true} onPromoteFromBacklog={promoteSpy} />));
    expect(screen.getByText('ค้าง 2W')).toBeTruthy();
    const backlog = screen.getByRole('region', { name: /Backlog/ });
    expect(within(backlog).getByText('Future Lead Time Roadmap')).toBeTruthy();
    expect(within(backlog).queryByText(/ค้าง \d+W/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /ดึงเข้าสัปดาห์นี้/ }));
    expect(promoteSpy).toHaveBeenCalledWith('t2');
  });

  it('hides internal tasks and every edit control in Meeting Mode', () => {
    render(wrap(<MilestonesTasksTab workstreamId="w" milestones={[]} roster={[]} tasks={tasks} canEdit={true} />, true));
    expect(document.body.innerHTML).not.toContain('SECRET internal task');
    expect(screen.queryByRole('button', { name: /ดึงเข้าสัปดาห์นี้/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /เพิ่มงาน/ })).toBeNull();
  });

  it('does not show carry-over badges for archived workstreams', () => {
    render(wrap(<MilestonesTasksTab workstreamId="w" workstreamStatus="archived" milestones={[]} roster={[]} tasks={tasks} canEdit={false} />));
    expect(screen.queryByText('ค้าง 2W')).toBeNull();
  });

  it('requires a resolution note when resolving an issue', () => {
    render(
      wrap(
        <IssuesBlockersTab
          workstreamId="w"
          issues={[{ id: 'i9', title: 'รอสิทธิ์ DB', status: 'open', severity: 'high', category: 'dependency', waiting_on: 'IT', opened_at: '2026-12-15T03:00:00Z', carry_over_count: 1, visibility: 'leadership_visible', resolution_note: null, resolved_at: null, owner_id: null, description: '' } as never]}
          roster={[]}
          canEdit={true}
          now={new Date('2026-12-21T10:00:00+07:00')}
        />,
      ),
    );
    expect(screen.getByText('ค้าง 6 วัน')).toBeTruthy();
    expect(screen.getByText('รอ: IT')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกการแก้ไข' }));
    expect(upsertIssueAction).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('วิธีแก้ไข (Resolution note)'), { target: { value: 'IT เปิดสิทธิ์แล้ว' } });
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกการแก้ไข' }));
    expect(upsertIssueAction).toHaveBeenCalledWith({ id: 'i9', workstream_id: 'w', status: 'resolved', resolution_note: 'IT เปิดสิทธิ์แล้ว' });
  });
});
