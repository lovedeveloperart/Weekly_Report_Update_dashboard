import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { CycleMatrixTab } from '@/components/cycles/cycle-matrix-tab';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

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
      />
    );
    expect(container.querySelector('[data-week="2026-W49"]')?.getAttribute('data-state')).toBe('none');
    expect(container.querySelector('[data-week="2026-W51"]')?.getAttribute('data-state')).toBe('pending');
  });

  it('masks distributor display_name with zero tooltip leak and contains zero baht/currency columns', () => {
    const { container } = render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <CycleMatrixTab
          workstreamId="ws-part"
          cycles={[{
            id: 'c1', name: 'Q4 2026', is_active: true,
            stages: [
              { id: 'stage_1', order: 1, label: 'รอไฟล์ Excel', short_label: 'รอไฟล์', counts_as_ready_for_head: false, is_terminal: false },
              { id: 'stage_6', order: 6, label: 'ส่ง Head of Procurement', short_label: 'ส่ง Head', counts_as_ready_for_head: true, is_terminal: false },
            ],
          } as any]}
          entities={[{
            id: 'e1', cycle_id: 'c1', display_name: 'REAL_VENDOR_CORP', alias_code: 'DIST-03',
            current_stage_id: 'stage_1', reconciliation_status: 'mismatch', variance_note: 'PO ปลายเดือนยังไม่เข้า SAP',
          } as any]}
          canEdit={true}
        />
      </MeetingModeProvider>
    );
    expect(container.innerHTML).not.toContain('REAL_VENDOR_CORP');
    expect(screen.getByText('DIST-03')).toBeTruthy();
    expect(container.textContent).not.toMatch(/฿|บาท|Amount|Rebate %/i);
  });
});
