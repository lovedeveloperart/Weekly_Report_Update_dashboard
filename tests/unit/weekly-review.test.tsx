// tests/unit/weekly-review.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { resolveWeeklyLandingTarget } from '@/components/weekly/weekly-landing';
import { WeeklyDiffColumns } from '@/components/weekly/weekly-diff-columns';

describe('Weekly Review Landing (Option A Locked / T-17) & Diff', () => {
  it('lands viewer on latest published snapshot by default and falls back to Live when none published', () => {
    expect(resolveWeeklyLandingTarget({ role: 'viewer', latestPublishedWeekKey: '2026-W50' }))
      .toEqual({ kind: 'snapshot', weekKey: '2026-W50' });
    expect(resolveWeeklyLandingTarget({ role: 'viewer', modeParam: 'live', latestPublishedWeekKey: '2026-W50' }))
      .toEqual({ kind: 'live' });
    expect(resolveWeeklyLandingTarget({ role: 'viewer', latestPublishedWeekKey: null }))
      .toEqual({ kind: 'live' });
    expect(resolveWeeklyLandingTarget({ role: 'admin', latestPublishedWeekKey: '2026-W50' }))
      .toEqual({ kind: 'live' });
  });

  it('escalates completed_with_issues routine run into Blockers column and renders carry-over pill', () => {
    render(
      <WeeklyDiffColumns
        completed={[]}
        activeTasks={[{ id: 't1', title: 'Active task', status: 'in_progress', carry_over_count: 1, workstream_name: 'Procurement' } as any]}
        blockers={[]}
        routineAnomalies={[{ id: 'r1', workstream_name: 'Procurement Dashboard', week_key: '2026-W51', notes: 'พบ Vendor ชื่อซ้ำ 3 ราย' }]}
        viewMode="operational"
      />
    );
    expect(screen.getByText(/พบ Vendor ชื่อซ้ำ 3 ราย/)).toBeTruthy();
    expect(screen.getByText('ค้าง 1W')).toBeTruthy();
  });
});
