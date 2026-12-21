import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const createComment = vi.fn().mockResolvedValue({ ok: true, data: { comment_id: 'c1', action_item_id: 'a1' } });
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/actions/comments-actions', () => ({
  createCommentWithOptionalFollowupAction: (...a: unknown[]) => createComment(...a),
  resolveActionItemAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
  updateOwnCommentAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
  deleteCommentAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
}));

import { CommentsThread } from '@/components/comments/comments-thread';
import { BlockersHubView } from '@/components/blockers/blockers-hub-view';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

const wrap = (ui: React.ReactNode, meeting = false) => (
  <MeetingModeProvider defaultView="operational" defaultMaskAliases={true} initialMeetingMode={meeting}>
    {ui}
  </MeetingModeProvider>
);

beforeEach(() => createComment.mockClear());

describe('Comments Thread & Follow-up Non-Leakage Guard (RF-4)', () => {
  it('unchecks and disables Follow-up Action Item flag when editor selects team_internal', () => {
    render(
      wrap(
        <CommentsThread
          targetType="workstream"
          targetId="ws-1"
          comments={[]}
          roster={[]}
          currentProfile={{ id: 'u1', role: 'editor', full_name: 'BA' } as never}
        />,
      ),
    );
    const flagBox = screen.getByLabelText(/แท็กเป็นรายการติดตาม/i) as HTMLInputElement;
    fireEvent.click(flagBox);
    expect(flagBox.checked).toBe(true);
    fireEvent.click(screen.getByLabelText(/ภายในทีม/i));
    expect(flagBox.checked).toBe(false);
    expect(flagBox.disabled).toBe(true);
  });

  it('forces leadership visibility for viewers and sends the follow-up with a raised-by label', async () => {
    render(
      wrap(
        <CommentsThread
          targetType="workstream"
          targetId="00000000-0000-4000-8000-000000000001"
          workstreamId="00000000-0000-4000-8000-000000000001"
          comments={[]}
          roster={[]}
          currentProfile={{ id: 'u2', role: 'viewer', viewer_tier: 'head_of_procurement', full_name: 'Head' } as never}
        />,
      ),
    );
    expect(screen.queryByLabelText(/ภายในทีม/i)).toBeNull();
    fireEvent.change(screen.getByLabelText('เขียนคอมเมนต์'), { target: { value: 'ขอสรุปรอบส่ง Partner Meeting' } });
    fireEvent.click(screen.getByLabelText(/แท็กเป็นรายการติดตาม/i));
    fireEvent.click(screen.getByRole('button', { name: 'ส่งคอมเมนต์' }));
    await waitFor(() => expect(createComment).toHaveBeenCalled());
    const arg = createComment.mock.calls[0][0];
    expect(arg.comment.visibility).toBe('leadership_visible');
    expect(arg.followup).toMatchObject({ title: 'ขอสรุปรอบส่ง Partner Meeting', raised_by_label: 'Head of Procurement' });
  });

  it('unmounts the composer and internal comments in Meeting Mode', () => {
    render(
      wrap(
        <CommentsThread
          targetType="task"
          targetId="t1"
          comments={[
            { id: 'a', author_id: 'u1', body: 'leadership note', visibility: 'leadership_visible', is_followup_flag: false, is_resolved: false, created_at: '2026-12-21T03:00:00Z' } as never,
            { id: 'b', author_id: 'u1', body: 'SECRET internal', visibility: 'team_internal', is_followup_flag: false, is_resolved: false, created_at: '2026-12-21T03:00:00Z' } as never,
          ]}
          roster={[{ id: 'u1', full_name: 'BA', role: 'editor', viewer_tier: null, is_active: true }]}
          currentProfile={{ id: 'u1', role: 'editor', full_name: 'BA' } as never}
        />,
        true,
      ),
    );
    expect(screen.queryByLabelText('เขียนคอมเมนต์')).toBeNull();
    expect(screen.getByText('leadership note')).toBeTruthy();
    expect(document.body.innerHTML).not.toContain('SECRET internal');
  });
});

describe('Blockers hub', () => {
  it('lists blockers by severity then age and shows waiting-on chips', () => {
    render(
      wrap(
        <BlockersHubView
          actionItems={[]}
          issues={[
            { id: 'i1', workstream_id: 'w', title: 'Medium old', severity: 'medium', status: 'open', waiting_on: 'IT', opened_at: '2026-12-01T03:00:00Z', carry_over_count: 2, visibility: 'leadership_visible', owner_id: null, category: 'dependency' } as never,
            { id: 'i2', workstream_id: 'w', title: 'Critical new', severity: 'critical', status: 'open', waiting_on: 'Distributor', opened_at: '2026-12-20T03:00:00Z', carry_over_count: 0, visibility: 'leadership_visible', owner_id: null, category: 'bug' } as never,
          ]}
          workstreams={[{ id: 'w', name: 'Partnership Dashboard', slug: 'partnership-dashboard' }]}
          roster={[]}
          canEdit={false}
          now={new Date('2026-12-21T10:00:00+07:00')}
        />,
      ),
    );
    const table = screen.getByRole('table', { name: /Blockers/ });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0].textContent).toContain('Critical new');
    expect(rows[1].textContent).toContain('ค้าง 20 วัน');
    expect(screen.getByText('รอ: Distributor')).toBeTruthy();
    expect(screen.getByText('ไม่มีรายการติดตามค้างอยู่จากสัปดาห์ก่อน')).toBeTruthy();
  });
});
