// tests/unit/workstreams-tasks.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { MilestonesTasksTab } from '@/components/workstreams/milestones-tasks-tab';

describe('Workstreams Milestones, Backlog Split & Issues', () => {
  it('separates Backlog into its own section with 0 carry-over badges and 1-click promote to todo', () => {
    const promoteSpy = vi.fn();
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
      <MilestonesTasksTab
        milestones={[]}
        roster={[]}
        tasks={[
          { id: 't1', title: 'Active PO Task', status: 'in_progress', carry_over_count: 2, visibility: 'leadership_visible' } as any,
          { id: 't2', title: 'Future Lead Time Roadmap', status: 'backlog', carry_over_count: 0, visibility: 'leadership_visible' } as any,
        ]}
        canEdit={true}
        onPromoteFromBacklog={promoteSpy}
      />
      </MeetingModeProvider>
    );
    expect(screen.getByText('ค้าง 2W')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /ดึงเข้าสัปดาห์นี้/ }));
    expect(promoteSpy).toHaveBeenCalledWith('t2');
  });
});
