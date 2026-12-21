import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const ensureRoutineRunAction = vi.fn().mockResolvedValue({ ok: true, data: { id: 'run-new' } });
const updateCycleEntityAction = vi.fn().mockResolvedValue({ ok: true, data: null });
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/actions/routines', () => ({
  ensureRoutineRunAction: (...a: unknown[]) => ensureRoutineRunAction(...a),
  updateRoutineRunAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
  updateRoutineTemplateAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
  syncPendingRunWithTemplateAction: vi.fn().mockResolvedValue({ ok: true, data: null }),
}));
vi.mock('@/lib/actions/cycles', () => ({
  updateCycleEntityAction: (...a: unknown[]) => updateCycleEntityAction(...a),
  cloneCycleAction: vi.fn().mockResolvedValue({ ok: true, data: {} }),
}));
vi.mock('@/lib/actions/workstreams', () => ({ upsertIssueAction: vi.fn().mockResolvedValue({ ok: true, data: { id: 'i1' } }) }));

import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { WeeklyRoutineTab } from '@/components/routines/weekly-routine-tab';
import { CycleMatrixTab } from '@/components/cycles/cycle-matrix-tab';
import { suggestNextCycleName } from '@/components/cycles/clone-cycle-modal';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

const wrap = (ui: ReactNode, mask = true) => (
  <MeetingModeProvider defaultView="operational" defaultMaskAliases={mask}>
    {ui}
  </MeetingModeProvider>
);

const stages = [
  { id: 'stage_1', order: 1, label: 'รอไฟล์ Excel', short_label: 'รอไฟล์', counts_as_ready_for_head: false, is_terminal: false },
  { id: 'stage_5', order: 5, label: 'ส่ง Manager', short_label: 'ส่ง Manager', counts_as_ready_for_head: false, is_terminal: false },
  { id: 'stage_6', order: 6, label: 'ส่ง Head of Procurement', short_label: 'ส่ง Head', counts_as_ready_for_head: true, is_terminal: false },
];

beforeEach(() => {
  ensureRoutineRunAction.mockClear();
  updateCycleEntityAction.mockClear();
});

describe('Procurement Routine Strip & Partnership Non-Financial Cycle Matrix', () => {
  it('distinguishes null (no run yet) from pending cells in 12-week strip', () => {
    const { container } = render(
      <RoutineConsistencyStrip
        history12w={[
          { week_key: '2026-W49', status: null },
          { week_key: '2026-W50', status: 'completed_with_issues' },
          { week_key: '2026-W51', status: 'pending' },
        ]}
        activeWeekKey="2026-W51"
      />,
    );
    expect(container.querySelector('[data-week="2026-W49"]')?.getAttribute('data-state')).toBe('none');
    expect(container.querySelector('[data-week="2026-W51"]')?.getAttribute('data-state')).toBe('pending');
    expect(container.querySelector('[data-week="2026-W50"]')?.getAttribute('data-state')).toBe('completed_with_issues');
  });

  it('masks distributor display_name with zero tooltip leak and contains zero baht/currency columns', () => {
    const { container } = render(
      wrap(
        <CycleMatrixTab
          workstreamId="ws-part"
          cycles={[{ id: 'c1', name: 'Q4 2026', is_active: true, stages } as never]}
          entities={[
            {
              id: 'e1', cycle_id: 'c1', display_name: 'REAL_VENDOR_CORP', alias_code: 'DIST-03',
              current_stage_id: 'stage_1', reconciliation_status: 'mismatch', variance_note: 'PO ปลายเดือนยังไม่เข้า SAP',
            } as never,
          ]}
          canEdit={true}
        />,
      ),
    );
    expect(container.innerHTML).not.toContain('REAL_VENDOR_CORP');
    expect(screen.getByText('DIST-03')).toBeTruthy();
    expect(container.textContent).not.toMatch(/฿|บาท|Amount|Rebate %/i);
  });
});

describe('Routine tab behaviour', () => {
  const template = {
    id: 't1', workstream_id: 'ws', name: 'คลีนชื่อ Vendor', is_active: true,
    steps: [{ id: 'proc_step_1', order: 1, title: 'ดึงรายการ Vendor', is_required: true }],
  } as never;

  it('viewers never trigger a database write when the week has no run yet', () => {
    render(wrap(<WeeklyRoutineTab workstreamId="ws" template={template} runs12w={[]} currentWeekKey="2026-W52" canEdit={false} />));
    expect(ensureRoutineRunAction).not.toHaveBeenCalled();
    expect(screen.getByText(/รอดำเนินการ · 0\/1 ขั้นตอน/)).toBeTruthy();
  });

  it('editors auto-ensure the current week run', async () => {
    render(wrap(<WeeklyRoutineTab workstreamId="ws" template={template} runs12w={[]} currentWeekKey="2026-W52" canEdit={true} />));
    await waitFor(() => expect(ensureRoutineRunAction).toHaveBeenCalledWith({ template_id: 't1', week_key: '2026-W52' }));
  });
});

describe('Cycle matrix behaviour', () => {
  it('asks for soft confirmation before moving a mismatch row to stage 5+', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(
      wrap(
        <CycleMatrixTab
          workstreamId="ws"
          cycles={[{ id: 'c1', name: 'Q4 2026', is_active: true, stages } as never]}
          entities={[{ id: 'e1', cycle_id: 'c1', display_name: 'X', alias_code: 'DIST-01', current_stage_id: 'stage_1', reconciliation_status: 'mismatch', variance_note: 'n' } as never]}
          canEdit={true}
        />,
      ),
    );
    fireEvent.change(screen.getByLabelText('ขั้นตอนของ DIST-01'), { target: { value: 'stage_5' } });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Mismatch'));
    expect(updateCycleEntityAction).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('sends the existing note when switching a row to mismatch', () => {
    render(
      wrap(
        <CycleMatrixTab
          workstreamId="ws"
          cycles={[{ id: 'c1', name: 'Q4 2026', is_active: true, stages } as never]}
          entities={[{ id: 'e2', cycle_id: 'c1', display_name: 'Y', alias_code: 'DIST-02', current_stage_id: 'stage_1', reconciliation_status: 'matched', variance_note: 'รอ PO' } as never]}
          canEdit={true}
        />,
      ),
    );
    fireEvent.change(screen.getByLabelText('ผลตรวจของ DIST-02'), { target: { value: 'mismatch' } });
    expect(updateCycleEntityAction).toHaveBeenCalledWith({ id: 'e2', reconciliation_status: 'mismatch', variance_note: 'รอ PO' });
  });

  it('renders closed cycles read-only', () => {
    render(
      wrap(
        <CycleMatrixTab
          workstreamId="ws"
          cycles={[{ id: 'c0', name: 'Q3 2026', is_active: false, stages } as never]}
          entities={[{ id: 'e3', cycle_id: 'c0', display_name: 'Z', alias_code: 'DIST-04', current_stage_id: 'stage_6', reconciliation_status: 'matched', variance_note: null } as never]}
          canEdit={true}
        />,
      ),
    );
    expect(screen.queryByLabelText('ขั้นตอนของ DIST-04')).toBeNull();
    expect(screen.queryByRole('button', { name: 'เริ่มรอบไตรมาสถัดไป' })).toBeNull();
  });

  it('suggests the next quarter name', () => {
    expect(suggestNextCycleName('Q4 2026')).toBe('Q1 2027');
    expect(suggestNextCycleName('Q2 2027')).toBe('Q3 2027');
    expect(suggestNextCycleName('Annual 2026')).toBe('Annual 2027');
    expect(suggestNextCycleName('Special')).toBe('');
  });
});
