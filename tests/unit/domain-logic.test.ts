import { describe, it, expect } from 'vitest';
import {
  getBangkokIsoWeek,
  computeBangkokCutoff,
  getSelectableDraftWeeks,
  computeIssueAgeDays,
  getWeekBounds,
  formatThaiWeekRange,
  formatWeekLabel,
  recentWeekKeys,
} from '@/lib/domain/iso-week';
import { isCarryOverEligible } from '@/lib/domain/carry-over';
import { buildLiveWeeklyDiff } from '@/lib/domain/weekly-diff';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { resolveFeaturedDeliverables, projectMeetingSafeView } from '@/lib/domain/snapshot-projection';
import { computeCycleSummary, formatCycleReadiness } from '@/lib/domain/cycle-summary';
import {
  createCommentSchema,
  passwordSchema,
  updateCycleEntitySchema,
  updateRoutineRunSchema,
  createTaskSchema,
  inviteUserSchema,
} from '@/lib/validation/schemas';
import { STATUS_LABELS, MICROCOPY, NAV_LABELS, formatCarryOverPill, formatBlockerAge } from '@/lib/domain/glossary';
import type { CycleStage } from '@/types/database';

describe('Domain Logic, ISO Week (RF-3), Alias Mask & Validation', () => {
  it('handles 53-week ISO boundary in Asia/Bangkok (2026-12-31 -> 2026-W53)', () => {
    const res = getBangkokIsoWeek(new Date('2026-12-31T10:00:00+07:00'));
    expect(res.weekKey).toBe('2026-W53');
    expect(res.weekStart).toBe('2026-12-28');
    expect(res.weekEnd).toBe('2027-01-03');
  });

  it('caps past-week cutoff at Sunday 23:59:59.999+07 and allows only current/prev unpublished week (RF-3)', () => {
    const monW52 = new Date('2026-12-21T10:00:00+07:00');
    expect(getSelectableDraftWeeks(monW52, ['2026-W50'])).toEqual(['2026-W52', '2026-W51']);
    expect(computeBangkokCutoff('2026-W51', monW52).toISOString()).toBe('2026-12-20T16:59:59.999Z');
    expect(computeIssueAgeDays('2026-12-21T02:00:00+07:00', monW52)).toBe(0);
  });

  it('never leaks display_name when maskAliases is true', () => {
    expect(formatCycleEntityLabel({ display_name: 'Secret Partner Co.', alias_code: 'DIST-01' }, true)).toEqual({
      primary: 'DIST-01',
      secondary: null,
    });
  });

  it('uses weekly_snapshots.featured_deliverable_ids over frozen is_featured flags', () => {
    const snap = {
      featured_deliverable_ids: ['d2'],
      leadership_payload: { deliverables: [{ id: 'd1', is_featured: true }, { id: 'd2', is_featured: false }] },
    } as unknown as Parameters<typeof resolveFeaturedDeliverables>[0];
    expect(resolveFeaturedDeliverables(snap).map((d) => d.id)).toEqual(['d2']);
  });

  it('rejects team_internal follow-up flag, passwords < 12 chars, and any emoji in glossary', () => {
    expect(
      createCommentSchema.safeParse({
        target_type: 'task',
        target_id: '00000000-0000-0000-0000-000000000001',
        body: 'secret internal note',
        visibility: 'team_internal',
        is_followup_flag: true,
      }).success,
    ).toBe(false);
    expect(passwordSchema.safeParse('short11char').success).toBe(false);
    expect(JSON.stringify({ STATUS_LABELS, MICROCOPY, NAV_LABELS })).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('ISO week edge cases (Bangkok)', () => {
  it('Monday 00:30 Bangkok is already the new week while it is still Sunday in UTC', () => {
    expect(getBangkokIsoWeek(new Date('2026-12-27T17:30:00Z')).weekKey).toBe('2026-W53');
    expect(getBangkokIsoWeek(new Date('2026-12-27T16:59:59Z')).weekKey).toBe('2026-W52');
  });

  it('resolves week bounds across year boundaries and rejects non-existent weeks', () => {
    expect(getWeekBounds('2026-W01')).toEqual({ weekStart: '2025-12-29', weekEnd: '2026-01-04' });
    expect(getWeekBounds('2027-W01')).toEqual({ weekStart: '2027-01-04', weekEnd: '2027-01-10' });
    expect(() => getWeekBounds('2025-W53')).toThrow();
    expect(() => getWeekBounds('2026-53')).toThrow();
  });

  it('keeps the current week cutoff at now and lets W53 follow W52 in draft choices', () => {
    const now = new Date('2026-12-30T12:00:00+07:00');
    expect(computeBangkokCutoff('2026-W53', now).toISOString()).toBe(now.toISOString());
    expect(getSelectableDraftWeeks(now, [])).toEqual(['2026-W53', '2026-W52']);
    expect(getSelectableDraftWeeks(now, ['2026-W53', '2026-W52'])).toEqual([]);
  });

  it('counts issue age in Bangkok calendar days', () => {
    const ref = new Date('2026-12-21T10:00:00+07:00');
    expect(computeIssueAgeDays('2026-12-20T23:30:00+07:00', ref)).toBe(1);
    expect(computeIssueAgeDays('2026-12-14T10:00:00+07:00', ref)).toBe(7);
    expect(computeIssueAgeDays('2026-12-22T10:00:00+07:00', ref)).toBe(0);
  });

  it('lists recent week keys across the 53-week year boundary', () => {
    expect(recentWeekKeys('2027-W02', 4)).toEqual(['2026-W52', '2026-W53', '2027-W01', '2027-W02']);
    expect(recentWeekKeys('2026-W52', 12)).toHaveLength(12);
    expect(recentWeekKeys('2026-W52', 12)[0]).toBe('2026-W41');
  });

  it('formats Thai week ranges within and across months and years', () => {
    expect(formatThaiWeekRange('2026-12-14', '2026-12-20')).toBe('14–20 ธ.ค. 2026');
    expect(formatThaiWeekRange('2026-11-30', '2026-12-06')).toBe('30 พ.ย. – 6 ธ.ค. 2026');
    expect(formatThaiWeekRange('2026-12-28', '2027-01-03')).toBe('28 ธ.ค. 2026 – 3 ม.ค. 2027');
    expect(formatWeekLabel('2026-W51')).toBe('2026-W51 · 14–20 ธ.ค. 2026');
  });
});

describe('Carry-over and weekly diff', () => {
  it('carries over only active work in active/maintenance workstreams, once per week', () => {
    const base = { workstreamStatus: 'active', lastCarriedWeekKey: null };
    expect(isCarryOverEligible({ ...base, status: 'todo' }, '2026-W52')).toBe(true);
    expect(isCarryOverEligible({ ...base, status: 'open' }, '2026-W52')).toBe(true);
    expect(isCarryOverEligible({ ...base, status: 'in_progress', workstreamStatus: 'maintenance' }, '2026-W52')).toBe(true);
    for (const status of ['backlog', 'done', 'resolved']) {
      expect(isCarryOverEligible({ ...base, status }, '2026-W52')).toBe(false);
    }
    expect(isCarryOverEligible({ ...base, status: 'blocked', workstreamStatus: 'archived' }, '2026-W52')).toBe(false);
    expect(isCarryOverEligible({ ...base, status: 'todo', lastCarriedWeekKey: '2026-W52' }, '2026-W52')).toBe(false);
  });

  it('builds the live diff without backlog, archived or already-captured items and escalates routine anomalies', () => {
    const diff = buildLiveWeeklyDiff({
      workstreams: [
        { id: 'ws', status: 'active' },
        { id: 'arch', status: 'archived' },
      ],
      tasks: [
        { id: 't-done', workstream_id: 'ws', status: 'done', captured_in_snapshot_id: null },
        { id: 't-captured', workstream_id: 'ws', status: 'done', captured_in_snapshot_id: 'snap' },
        { id: 't-todo', workstream_id: 'ws', status: 'todo', captured_in_snapshot_id: null },
        { id: 't-blocked', workstream_id: 'ws', status: 'blocked', captured_in_snapshot_id: null },
        { id: 't-backlog', workstream_id: 'ws', status: 'backlog', captured_in_snapshot_id: null },
        { id: 't-arch', workstream_id: 'arch', status: 'todo', captured_in_snapshot_id: null },
      ],
      issues: [
        { id: 'i-open', workstream_id: 'ws', status: 'open', captured_in_snapshot_id: null },
        { id: 'i-resolved', workstream_id: 'ws', status: 'resolved', captured_in_snapshot_id: null },
        { id: 'i-old', workstream_id: 'ws', status: 'resolved', captured_in_snapshot_id: 'snap' },
      ],
      routineRuns: [
        { id: 'r-bad', workstream_id: 'ws', status: 'completed_with_issues' },
        { id: 'r-ok', workstream_id: 'ws', status: 'completed' },
      ],
    });
    expect(diff.completedTasks.map((t) => t.id)).toEqual(['t-done']);
    expect(diff.resolvedIssues.map((i) => i.id)).toEqual(['i-resolved']);
    expect(diff.activeTasks.map((t) => t.id)).toEqual(['t-todo', 't-blocked']);
    expect(diff.openIssues.map((i) => i.id)).toEqual(['i-open']);
    expect(diff.routineAnomalies.map((r) => r.id)).toEqual(['r-bad']);
  });
});

describe('Meeting Mode / print projection (RF-4)', () => {
  it('removes team_internal rows and internal notes at any depth when presenting or printing', () => {
    const data = {
      headline: 'H',
      internal_payload: { secret: true },
      snapshot_internal_notes: { notes: 'secret' },
      workstreams: [
        {
          tasks: [
            { id: 'a', visibility: 'leadership_visible' },
            { id: 'b', visibility: 'team_internal' },
          ],
        },
      ],
    };
    const safe = projectMeetingSafeView(data, { meetingMode: true });
    expect(JSON.stringify(safe)).not.toMatch(/secret|"b"/);
    expect(safe.workstreams[0].tasks.map((t) => t.id)).toEqual(['a']);
    expect(projectMeetingSafeView(data, { meetingMode: false, isPrint: true })).not.toHaveProperty('internal_payload');
    expect(projectMeetingSafeView(data, { meetingMode: false })).toBe(data);
  });

  it('shows the real name with the alias when masking is off', () => {
    expect(formatCycleEntityLabel({ display_name: 'Partner Co.', alias_code: 'DIST-01' }, false)).toEqual({
      primary: 'Partner Co.',
      secondary: 'DIST-01',
    });
  });
});

describe('Cycle summary', () => {
  const stages: CycleStage[] = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    id: `stage_${n}`,
    order: n,
    label: `L${n}`,
    short_label: `S${n}`,
    counts_as_ready_for_head: n >= 6,
    is_terminal: n === 7,
  }));

  it('matches the SQL payload summary shape and readiness rules', () => {
    const s = computeCycleSummary(stages, [
      { current_stage_id: 'stage_6', reconciliation_status: 'matched' },
      { current_stage_id: 'stage_7', reconciliation_status: 'matched' },
      { current_stage_id: 'stage_3', reconciliation_status: 'mismatch' },
      { current_stage_id: 'stage_1', reconciliation_status: 'not_checked' },
    ]);
    expect(s).toMatchObject({ total: 4, matched: 2, mismatch: 1, not_checked: 1, ready_for_head: 2, ready_for_meeting: 1 });
    expect(s.stage_counts).toHaveLength(7);
    expect(s.stage_counts.find((c) => c.stage_id === 'stage_6')).toEqual({ stage_id: 'stage_6', label: 'L6', count: 1 });
    expect(formatCycleReadiness(s)).toBe('พร้อมส่ง Head 2/4 เจ้า · Matched 2 · Mismatch 1 · รอตรวจ 1');
  });
});

describe('Glossary formatting', () => {
  it('uses the exact pinned labels', () => {
    expect(STATUS_LABELS.health.on_track).toBe('ปกติ · On Track');
    expect(STATUS_LABELS.health.at_risk).toBe('เฝ้าระวัง · At Risk');
    expect(STATUS_LABELS.health.blocked).toBe('ติดขัด · Blocked');
    expect(STATUS_LABELS.task.backlog).toBe('Backlog');
    expect(STATUS_LABELS.routine.completed).toBe('เรียบร้อย');
    expect(STATUS_LABELS.routine.completed_with_issues).toBe('เสร็จ (มีประเด็น)');
    expect(MICROCOPY.liveChip).toBe('Live · สัปดาห์นี้');
  });

  it('formats carry-over pills and blocker ages with the pinned tone thresholds', () => {
    expect(formatCarryOverPill(1)).toEqual({ label: 'ค้าง 1W', tooltip: 'ค้างมา 1 สัปดาห์', tone: 'neutral' });
    expect(formatCarryOverPill(2)?.tone).toBe('ochre');
    expect(formatCarryOverPill(3)?.tone).toBe('brick');
    expect(formatCarryOverPill(0)).toBeNull();
    expect(formatBlockerAge(0)).toEqual({ label: 'เปิดวันนี้', tone: 'neutral' });
    expect(formatBlockerAge(2)).toEqual({ label: 'ค้าง 2 วัน', tone: 'neutral' });
    expect(formatBlockerAge(3).tone).toBe('ochre');
    expect(formatBlockerAge(7).tone).toBe('brick');
  });
});

describe('Validation schemas', () => {
  const uuid = '00000000-0000-0000-0000-000000000001';

  it('requires a variance note for mismatch and notes for routine exceptions', () => {
    expect(updateCycleEntitySchema.safeParse({ id: uuid, reconciliation_status: 'mismatch' }).success).toBe(false);
    expect(
      updateCycleEntitySchema.safeParse({ id: uuid, reconciliation_status: 'mismatch', variance_note: 'รอ PO ปลายเดือน' }).success,
    ).toBe(true);
    expect(updateRoutineRunSchema.safeParse({ id: uuid, status: 'skipped', notes: 'abc' }).success).toBe(false);
    expect(updateRoutineRunSchema.safeParse({ id: uuid, status: 'completed' }).success).toBe(true);
  });

  it('only accepts http(s) links and canonical enums', () => {
    expect(updateCycleEntitySchema.safeParse({ id: uuid, external_link: 'javascript:alert(1)' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ workstream_id: uuid, title: 'X', status: 'waiting' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ workstream_id: uuid, title: 'งานใหม่' }).success).toBe(true);
  });

  it('requires a viewer tier exactly when inviting a viewer', () => {
    expect(inviteUserSchema.safeParse({ email: 'm@example.test', full_name: 'M', role: 'viewer' }).success).toBe(false);
    expect(
      inviteUserSchema.safeParse({ email: 'm@example.test', full_name: 'M', role: 'viewer', viewer_tier: 'manager' }).success,
    ).toBe(true);
    expect(
      inviteUserSchema.safeParse({ email: 'e@example.test', full_name: 'E', role: 'editor', viewer_tier: 'manager' }).success,
    ).toBe(false);
  });
});
