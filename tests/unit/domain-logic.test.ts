import { describe, it, expect } from 'vitest';
import { getBangkokIsoWeek, computeBangkokCutoff, getSelectableDraftWeeks, computeIssueAgeDays, formatThaiWeekRange, toIsoWeekday } from '@/lib/domain/iso-week';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { resolveFeaturedDeliverables, projectMeetingSafeView } from '@/lib/domain/snapshot-projection';
import { buildLiveWeeklyDiff } from '@/lib/domain/weekly-diff';
import { computeCycleSummary } from '@/lib/domain/cycle-summary';
import { isCarryOverEligible } from '@/lib/domain/carry-over';
import { createCommentSchema, passwordSchema, updateCycleEntitySchema, updateRoutineRunSchema, createIssueSchema } from '@/lib/validation/schemas';
import { STATUS_LABELS, MICROCOPY } from '@/lib/domain/glossary';

const ID = '00000000-0000-4000-8000-000000000001';

describe('Domain Logic, ISO Week (RF-3), Alias Mask & Validation', () => {
  it('handles 53-week ISO boundary in Asia/Bangkok', () => {
    const res = getBangkokIsoWeek(new Date('2026-12-31T10:00:00+07:00'));
    expect(res).toEqual({ weekKey: '2026-W53', weekStart: '2026-12-28', weekEnd: '2027-01-03' });
    // 18:00 UTC Sunday is already Monday in Bangkok.
    expect(getBangkokIsoWeek(new Date('2026-12-20T18:00:00Z')).weekKey).toBe('2026-W52');
  });

  it('converts the stored meeting day (0=Sun..6=Sat) to an ISO weekday (1=Mon..7=Sun)', () => {
    expect([0, 1, 5, 6].map(toIsoWeekday)).toEqual([7, 1, 5, 6]);
    expect(toIsoWeekday(undefined)).toBeUndefined();
  });

  it('caps past-week cutoff at Sunday 23:59:59.999+07 and allows only current/prev unpublished week (RF-3)', () => {
    const monW52 = new Date('2026-12-21T10:00:00+07:00');
    expect(getSelectableDraftWeeks(monW52, ['2026-W50'])).toEqual(['2026-W52', '2026-W51']);
    expect(getSelectableDraftWeeks(monW52, ['2026-W51'])).toEqual(['2026-W52']);
    expect(computeBangkokCutoff('2026-W51', monW52).toISOString()).toBe('2026-12-20T16:59:59.999Z');
    expect(computeBangkokCutoff('2026-W52', monW52)).toEqual(monW52);
    expect(computeIssueAgeDays('2026-12-21T02:00:00+07:00', monW52)).toBe(0);
    expect(computeIssueAgeDays('2026-12-18T23:00:00+07:00', monW52)).toBe(3);
  });

  it('formats Thai week ranges within and across months and years', () => {
    expect(formatThaiWeekRange('2026-12-14', '2026-12-20')).toBe('14–20 ธ.ค. 2026');
    expect(formatThaiWeekRange('2026-11-30', '2026-12-06')).toBe('30 พ.ย. – 6 ธ.ค. 2026');
    expect(formatThaiWeekRange('2026-12-28', '2027-01-03')).toBe('28 ธ.ค. 2026 – 3 ม.ค. 2027');
  });

  it('never leaks display_name when maskAliases is true', () => {
    expect(formatCycleEntityLabel({ display_name: 'Secret Partner Co.', alias_code: 'DIST-01' }, true))
      .toEqual({ primary: 'DIST-01', secondary: null });
  });

  it('uses weekly_snapshots.featured_deliverable_ids over frozen is_featured flags', () => {
    const snap = {
      featured_deliverable_ids: ['d2'],
      leadership_payload: { deliverables: [{ id: 'd1', is_featured: true }, { id: 'd2', is_featured: false }] },
    } as never;
    expect(resolveFeaturedDeliverables(snap).map((d) => d.id)).toEqual(['d2']);
  });

  it('drops team_internal records and internal notes from meeting/print views only', () => {
    const data = { internalNotes: { notes: 'x' }, tasks: [{ id: 'a', visibility: 'team_internal' }, { id: 'b', visibility: 'leadership_visible' }] };
    expect(projectMeetingSafeView(data, { meetingMode: true })).toEqual({ tasks: [{ id: 'b', visibility: 'leadership_visible' }] });
    expect(projectMeetingSafeView(data, { meetingMode: false, isPrint: true }).tasks).toHaveLength(1);
    expect(projectMeetingSafeView(data, { meetingMode: false })).toBe(data);
  });

  it('builds a live diff without backlog, archived or (for leadership) internal work', () => {
    const ws = (id: string, status: string) => ({ id, name: id, status, sort_order: 1, health: 'on_track', enabled_modules: { weekly_routine: true } });
    const task = (id: string, status: string, extra: object = {}) =>
      ({ id, workstream_id: 'w1', title: id, status, visibility: 'leadership_visible', carry_over_count: 0, captured_in_snapshot_id: null, created_at: '2026-12-01T00:00:00Z', ...extra });
    const diff = buildLiveWeeklyDiff({
      now: new Date('2026-12-21T10:00:00+07:00'),
      includeInternal: false,
      workstreams: [ws('w1', 'active'), ws('w2', 'archived')] as never,
      tasks: [
        task('done', 'done', { completed_at: '2026-12-21T01:00:00Z' }),
        task('captured', 'done', { captured_in_snapshot_id: 's', completed_at: '2026-12-01T00:00:00Z' }),
        task('todo', 'todo'), task('backlog', 'backlog'), task('stuck', 'blocked'),
        task('secret', 'todo', { visibility: 'team_internal' }),
        task('gone', 'todo', { workstream_id: 'w2' }),
      ] as never,
      issues: [{ id: 'i1', workstream_id: 'w1', title: 'issue', status: 'open', visibility: 'leadership_visible', opened_at: '2026-12-18T00:00:00Z', carry_over_count: 1, severity: 'high', waiting_on: 'IT' }] as never,
      routineTemplates: [{ id: 't', workstream_id: 'w1', name: 'Routine', is_active: true, steps: [] }] as never,
      routineRuns: [{ id: 'r1', workstream_id: 'w1', template_id: 't', week_key: '2026-W52', status: 'completed_with_issues', visibility: 'leadership_visible', notes: 'ชื่อซ้ำ', step_states: [] }] as never,
    });
    expect(diff.completed.map((t) => t.id)).toEqual(['done']);
    expect(diff.activeTasks.map((t) => t.id)).toEqual(['todo']);
    expect(diff.blockers.map((b) => b.id).sort()).toEqual(['i1', 'stuck']);
    expect(diff.routineAnomalies).toEqual([{ id: 'r1', workstream_name: 'w1', week_key: '2026-W52', notes: 'ชื่อซ้ำ' }]);
  });

  it('summarises cycle stages and scopes carry-over like the publish RPC', () => {
    const stages = [
      { id: 's1', order: 1, label: 'A', counts_as_ready_for_head: false, is_terminal: false },
      { id: 's2', order: 2, label: 'B', counts_as_ready_for_head: true, is_terminal: true },
    ] as never;
    expect(computeCycleSummary(stages, [
      { current_stage_id: 's2', reconciliation_status: 'matched' },
      { current_stage_id: 's1', reconciliation_status: 'mismatch' },
    ])).toMatchObject({ total: 2, matched: 1, mismatch: 1, not_checked: 0, ready_for_head: 1, ready_for_meeting: 1 });
    const base = { workstreamStatus: 'active', lastCarriedWeekKey: null };
    expect(isCarryOverEligible({ ...base, status: 'todo' }, '2026-W52')).toBe(true);
    expect(isCarryOverEligible({ ...base, status: 'backlog' }, '2026-W52')).toBe(false);
    expect(isCarryOverEligible({ ...base, status: 'todo', workstreamStatus: 'archived' }, '2026-W52')).toBe(false);
    expect(isCarryOverEligible({ ...base, status: 'open', lastCarriedWeekKey: '2026-W52' }, '2026-W52')).toBe(false);
  });

  it('rejects team_internal follow-up flag, passwords < 12 chars, and any emoji in glossary', () => {
    expect(createCommentSchema.safeParse({ target_type: 'task', target_id: ID, body: 'secret internal note', visibility: 'team_internal', is_followup_flag: true }).success).toBe(false);
    expect(passwordSchema.safeParse('short11char').success).toBe(false);
    expect(JSON.stringify({ STATUS_LABELS, MICROCOPY })).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('requires a note on mismatch / anomaly and rejects non-http links', () => {
    expect(updateCycleEntitySchema.safeParse({ id: ID, reconciliation_status: 'mismatch' }).success).toBe(false);
    expect(updateCycleEntitySchema.safeParse({ id: ID, reconciliation_status: 'mismatch', variance_note: 'รอไฟล์' }).success).toBe(true);
    expect(updateRoutineRunSchema.safeParse({ id: ID, status: 'skipped', notes: 'no' }).success).toBe(false);
    expect(updateCycleEntitySchema.safeParse({ id: ID, external_link: 'javascript:alert(1)' }).success).toBe(false);
    expect(createIssueSchema.safeParse({ workstream_id: ID, title: 'x', category: 'bug', severity: 'low' }).success).toBe(true);
  });
});
