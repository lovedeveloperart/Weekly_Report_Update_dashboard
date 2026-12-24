// tests/unit/meeting-mode-privacy.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { WeeklyReviewView } from '@/components/weekly/weekly-review-view';

describe('Meeting Mode Draft Hard Privacy Veil (RF-4)', () => {
  it('hard-unmounts team_internal tasks, snapshot_internal_notes, edit controls, and real distributor names on Draft', () => {
    const { container } = render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true} initialMeetingMode={true}>
        <WeeklyReviewView
          mode="snapshot"
          profile={{ role: 'admin', full_name: 'Owner', default_view: 'operational' } as any}
          roster={[]}
          signedUrls={{}}
          snapshot={{
            id: 's1', week_key: '2026-W51', status: 'draft', headline: 'W51 Draft Headline',
            featured_deliverable_ids: [],
            leadership_payload: {
              workstreams: [{
                id: 'w2', slug: 'partnership-dashboard', name: 'Partnership Dashboard',
                status: 'active', health: 'at_risk', current_phase: 'Q4', progress_percent: 60,
                enabled_modules: { milestones: true, issues: true, weekly_routine: false, cycle_matrix: true },
                milestones: [], completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [],
                cycles: [{
                  cycle_id: 'c1', name: 'Q4 2026', stages: [],
                  summary: { total: 1, matched: 1, mismatch: 0, not_checked: 0, ready_for_head: 1, ready_for_meeting: 0, stage_counts: [] },
                  entities: [{ id: 'e1', display_name: 'CONFIDENTIAL_PARTNER_XYZ', alias_code: 'DIST-01', current_stage_id: 'stage_6', reconciliation_status: 'matched', variance_note: 'ok' }],
                }],
              }],
              deliverables: [],
            },
          } as any}
          internalNotes={{ notes: 'SECRET_INTERNAL_PREP_NOTE', internal_payload: { workstreams: [{ active_tasks: [{ id: 'ti1', title: 'SECRET_INTERNAL_TASK' }] }] } } as any}
          actionItems={[]}
          comments={[]}
        />
      </MeetingModeProvider>
    );

    expect(container.innerHTML).not.toContain('SECRET_INTERNAL_PREP_NOTE');
    expect(container.innerHTML).not.toContain('SECRET_INTERNAL_TASK');
    expect(container.innerHTML).not.toContain('CONFIDENTIAL_PARTNER_XYZ');
    expect(screen.getByText('DIST-01')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /เผยแพร่|แก้ไขหมายเหตุ/ })).toBeNull();
  });
});
