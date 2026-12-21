import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/lib/actions/comments-actions', () => ({ resolveActionItemAction: vi.fn() }));

import { resolveWeeklyLandingTarget } from '@/components/weekly/weekly-landing';
import { WeeklyDiffColumns } from '@/components/weekly/weekly-diff-columns';
import { FollowupBanner } from '@/components/weekly/followup-banner';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';
import { mergePayloads, buildDiffFromPayload } from '@/lib/domain/weekly-view';
import type { SnapshotPayloadV1 } from '@/types/database';

const ws = (over: Record<string, unknown> = {}) => ({
  id: 'w1', slug: 'p', name: 'Procurement Dashboard', status: 'active', health: 'on_track', current_phase: '', progress_percent: 0,
  owner_id: null, owner_name: null, enabled_modules: { milestones: true, issues: true, weekly_routine: true, cycle_matrix: false },
  primary_link: null, sort_order: 1, milestones: [], completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [], cycles: [],
  ...over,
});
const payload = (workstreams: unknown[], deliverables: unknown[] = []) =>
  ({ schema_version: 1, week_key: '2026-W52', week_start: '2026-12-21', week_end: '2026-12-27', captured_at: '', cutoff_at: '', summary_metrics: {}, workstreams, deliverables }) as unknown as SnapshotPayloadV1;

describe('Weekly Review Landing (Option A Locked / T-17) & Diff', () => {
  it('lands viewer on latest published snapshot by default and falls back to Live when none published', () => {
    expect(resolveWeeklyLandingTarget({ role: 'viewer', latestPublishedWeekKey: '2026-W50' })).toEqual({ kind: 'snapshot', weekKey: '2026-W50' });
    expect(resolveWeeklyLandingTarget({ role: 'viewer', modeParam: 'live', latestPublishedWeekKey: '2026-W50' })).toEqual({ kind: 'live' });
    expect(resolveWeeklyLandingTarget({ role: 'viewer', latestPublishedWeekKey: null })).toEqual({ kind: 'live' });
    expect(resolveWeeklyLandingTarget({ role: 'admin', latestPublishedWeekKey: '2026-W50' })).toEqual({ kind: 'live' });
  });

  it('escalates completed_with_issues routine run into Blockers column and renders carry-over pill', () => {
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases>
        <WeeklyDiffColumns
          completed={[]}
          activeTasks={[{ id: 't1', title: 'Active task', status: 'in_progress', carry_over_count: 1, workstream_name: 'Procurement' } as never]}
          blockers={[]}
          routineAnomalies={[{ id: 'r1', workstream_name: 'Procurement Dashboard', week_key: '2026-W51', notes: 'พบ Vendor ชื่อซ้ำ 3 ราย' }]}
          viewMode="operational"
        />
      </MeetingModeProvider>,
    );
    expect(screen.getByText(/พบ Vendor ชื่อซ้ำ 3 ราย/)).toBeTruthy();
    expect(screen.getByText('ค้าง 1W')).toBeTruthy();
  });
});

describe('Payload merge & diff', () => {
  it('tags internal items so Meeting Mode / viewers can drop them', () => {
    const lead = payload([ws({ active_tasks: [{ id: 'a', title: 'lead', carry_over_count: 0, status: 'todo' }] })]);
    const internal = payload([ws({ active_tasks: [{ id: 'b', title: 'internal', carry_over_count: 0, status: 'todo' }] })], [{ id: 'd2', title: 'x' }]);
    const merged = mergePayloads(lead, internal);
    expect(merged.workstreams[0].active_tasks.map((t) => [t.id, (t as { visibility?: string }).visibility])).toEqual([
      ['a', 'leadership_visible'],
      ['b', 'team_internal'],
    ]);
    expect((merged.deliverables[0] as { visibility?: string }).visibility).toBe('team_internal');
    expect(mergePayloads(lead, null)).toEqual(mergePayloads(lead, null));
  });

  it('executive view keeps high-signal items only; operational keeps everything', () => {
    const p = payload([
      ws({
        active_tasks: [
          { id: 'c0', title: 'fresh', status: 'todo', carry_over_count: 0 },
          { id: 'c2', title: 'carried', status: 'in_progress', carry_over_count: 2 },
        ],
        open_issues: [
          { id: 'i-low', title: 'low new', severity: 'low', age_days: 1, waiting_on: 'IT', status: 'open', carry_over_count: 0 },
          { id: 'i-crit', title: 'crit', severity: 'critical', age_days: 0, waiting_on: 'IT', status: 'open', carry_over_count: 0 },
          { id: 'i-aged', title: 'aged', severity: 'medium', age_days: 9, waiting_on: 'Distributor', status: 'open', carry_over_count: 1 },
        ],
        routine_runs: [{ id: 'r', status: 'completed_with_issues', week_key: '2026-W52', notes: 'ชื่อซ้ำ', template_name: 'คลีน' }],
      }),
    ]);
    const exec = buildDiffFromPayload(p, 'executive');
    expect(exec.activeTasks.map((t) => t.id)).toEqual(['c2']);
    expect(exec.blockers.map((b) => b.id)).toEqual(['i-crit', 'i-aged']);
    expect(exec.routineAnomalies).toHaveLength(1);
    const ops = buildDiffFromPayload(p, 'operational');
    expect(ops.activeTasks.map((t) => t.id)).toEqual(['c2', 'c0']);
    expect(ops.blockers).toHaveLength(3);
  });
});

describe('Follow-up banner', () => {
  it('shows at most 3 items in executive view and hides when none are open', () => {
    const items = [1, 2, 3, 4].map((n) => ({ id: `a${n}`, title: `ติดตาม ${n}`, raised_by_label: 'Manager', status: 'open', due_week: null, origin_week_key: '2026-W51', workstream_name: null }));
    const { container, rerender } = render(
      <MeetingModeProvider defaultView="executive" defaultMaskAliases>
        <FollowupBanner items={items as never} canEdit={false} viewMode="executive" />
      </MeetingModeProvider>,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /ดูทั้งหมด \(4\)/ })).toBeTruthy();
    rerender(
      <MeetingModeProvider defaultView="executive" defaultMaskAliases>
        <FollowupBanner items={[]} canEdit={false} viewMode="executive" />
      </MeetingModeProvider>,
    );
    expect(container.textContent).toBe('');
  });
});
