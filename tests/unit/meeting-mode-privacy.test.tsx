import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => '/weekly' }));
vi.mock('@/lib/actions/snapshots', () => ({ prepareWeeklyDraftAction: vi.fn(), publishWeeklySnapshotAction: vi.fn(), updatePublishedNotesAction: vi.fn() }));
vi.mock('@/lib/actions/comments-actions', () => ({
  resolveActionItemAction: vi.fn(),
  createCommentWithOptionalFollowupAction: vi.fn(),
  updateOwnCommentAction: vi.fn(),
  deleteCommentAction: vi.fn(),
}));

import { MeetingModeProvider, useMeetingMode } from '@/components/layout/meeting-mode-context';
import { MeetingHotkeys } from '@/components/layout/meeting-hotkeys';
import { WeeklyReviewView } from '@/components/weekly/weekly-review-view';
import { MeetingModeDock } from '@/components/weekly/meeting-mode-dock';
import { mergePayloads } from '@/lib/domain/weekly-view';
import type { SnapshotPayloadV1 } from '@/types/database';

const wsBase = {
  id: 'w2', slug: 'partnership-dashboard', name: 'Partnership Dashboard', status: 'active', health: 'at_risk', current_phase: 'Q4',
  progress_percent: 60, owner_id: null, owner_name: null, primary_link: null, sort_order: 2,
  enabled_modules: { milestones: true, issues: true, weekly_routine: false, cycle_matrix: true },
  milestones: [], completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [],
};
const leadership = {
  schema_version: 1, week_key: '2026-W51', week_start: '2026-12-14', week_end: '2026-12-20', captured_at: '', cutoff_at: '', summary_metrics: {},
  workstreams: [{
    ...wsBase,
    cycles: [{
      cycle_id: 'c1', name: 'Q4 2026', stages: [],
      summary: { total: 1, matched: 1, mismatch: 0, not_checked: 0, ready_for_head: 1, ready_for_meeting: 0, stage_counts: [] },
      entities: [{ id: 'e1', display_name: 'CONFIDENTIAL_PARTNER_XYZ', alias_code: 'DIST-01', current_stage_id: 'stage_6', current_stage_label: 'ส่ง Head', reconciliation_status: 'matched', variance_note: 'ok' }],
    }],
  }],
  deliverables: [],
} as unknown as SnapshotPayloadV1;
const internal = {
  ...leadership,
  workstreams: [{ ...wsBase, cycles: [], active_tasks: [{ id: 'ti1', title: 'SECRET_INTERNAL_TASK', status: 'todo', carry_over_count: 0 }] }],
} as unknown as SnapshotPayloadV1;

function renderDraft(meeting: boolean) {
  return render(
    <MeetingModeProvider defaultView="operational" defaultMaskAliases={true} initialMeetingMode={meeting}>
      <WeeklyReviewView
        mode="draft"
        weekKey="2026-W51"
        liveWeekKey="2026-W52"
        payload={mergePayloads(leadership, internal)}
        snapshot={{ id: 's1', week_key: '2026-W51', status: 'draft', headline: 'W51 Draft Headline', featured_deliverable_ids: [], published_at: null, updated_at: '2026-12-18T00:00:00Z', internal_notes: 'SECRET_INTERNAL_PREP_NOTE' }}
        actionItems={[]}
        comments={[]}
        roster={[]}
        profile={{ id: 'u1', role: 'admin', full_name: 'Owner' }}
        signedUrls={{}}
        weeks={[]}
        selectableDraftWeeks={[]}
        viewerContext={null}
      />
    </MeetingModeProvider>,
  );
}

describe('Meeting Mode Draft Hard Privacy Veil (RF-4)', () => {
  it('hard-unmounts team_internal tasks, snapshot_internal_notes, edit controls, and real distributor names on Draft', () => {
    const { container } = renderDraft(true);
    expect(container.innerHTML).not.toContain('SECRET_INTERNAL_PREP_NOTE');
    expect(container.innerHTML).not.toContain('SECRET_INTERNAL_TASK');
    expect(container.innerHTML).not.toContain('CONFIDENTIAL_PARTNER_XYZ');
    expect(screen.getByText('DIST-01')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /เผยแพร่|แก้ไขหมายเหตุ|เตรียมสรุป/ })).toBeNull();
    expect(screen.getByText(/Draft Preview · ซ่อน Internal แล้ว/)).toBeTruthy();
  });

  it('shows internal items to the team outside Meeting Mode (sanity check of the fixture)', () => {
    const { container } = renderDraft(false);
    expect(container.innerHTML).toContain('SECRET_INTERNAL_TASK');
  });
});

describe('Presentation keyboard', () => {
  it('dock steps sections with arrows and ignores keys typed in inputs', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases initialMeetingMode>
        <MeetingModeDock sectionIndex={1} sectionCount={5} onPrev={onPrev} onNext={onNext} />
        <input aria-label="typing" />
      </MeetingModeProvider>,
    );
    expect(screen.getByText('02 / 05')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'PageUp' });
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrev).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText('typing'), { key: 'ArrowRight' });
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('M enters, A toggles mask, V toggles view, Esc exits (but closes an open dialog first)', () => {
    function Probe() {
      const m = useMeetingMode();
      return <span data-testid="s">{`${m.meetingMode}|${m.maskAliases}|${m.viewMode}`}</span>;
    }
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases>
        <MeetingHotkeys />
        <Probe />
      </MeetingModeProvider>,
    );
    const s = () => screen.getByTestId('s').textContent;
    fireEvent.keyDown(window, { key: 'a' });
    expect(s()).toBe('false|true|operational');
    fireEvent.keyDown(window, { key: 'm' });
    expect(s()).toBe('true|true|operational');
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.keyDown(window, { key: 'v' });
    expect(s()).toBe('true|false|executive');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(s()).toBe('true|false|executive');
    dialog.remove();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(s()).toBe('false|false|executive');
  });
});
