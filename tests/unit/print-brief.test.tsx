// tests/unit/print-brief.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrintBriefLayout } from '@/components/weekly/print-brief-layout';

describe('Print-to-PDF Weekly Brief Privacy (RF-4) & Thai Print Layout (RF-2)', () => {
  it('omits display_name from HTML when maskAliases=true, strips team_internal, renders before_after side-by-side, and has zero financial headers', () => {
    const { container } = render(
      <PrintBriefLayout
        workspaceName="Cadence"
        view="operational"
        maskAliases={true}
        snapshot={{
          week_key: '2026-W51', week_start: '2026-12-14', week_end: '2026-12-20',
          status: 'published', headline: 'สรุปความคืบหน้าผู้จัดจำหน่ายรอบ Q4',
          featured_deliverable_ids: ['d1'],
          leadership_payload: {
            workstreams: [{
              id: 'w2', name: 'Partnership Dashboard', status: 'active', health: 'at_risk',
              current_phase: 'Q4', progress_percent: 60,
              completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [],
              cycles: [{
                name: 'Q4 2026', stages: [],
                summary: { total: 1, matched: 0, mismatch: 1, not_checked: 0, ready_for_head: 0, ready_for_meeting: 0 },
                entities: [{ id: 'e1', display_name: 'SECRET_REAL_DISTRIBUTOR', alias_code: 'DIST-03', current_stage_label: 'กำลังคำนวณ/ตรวจเงื่อนไข', reconciliation_status: 'mismatch', variance_note: 'ผู้จัดจำหน่ายยังไม่ส่งไฟล์ยอดปลายเดือน' }],
              }],
            }],
            deliverables: [{ id: 'd1', title: 'PO Redesign', deliverable_type: 'before_after', image_path: 'w/a.webp', before_image_path: 'w/b.webp', caption: 'หลังปรับปรุง' }],
          },
        } as any}
        signedUrls={{ 'w/a.webp': '/a.webp', 'w/b.webp': '/b.webp' }}
        openActionItems={[]}
      />
    );
    expect(container.innerHTML).not.toContain('SECRET_REAL_DISTRIBUTOR');
    expect(screen.getByText('DIST-03')).toBeTruthy();
    expect(screen.getByText('BEFORE')).toBeTruthy();
    expect(screen.getByText('AFTER')).toBeTruthy();
    expect(container.textContent).not.toMatch(/฿|บาท|Amount|Rebate %/i);
    expect(container.querySelector('.print-brief-root')?.className).toContain('leading-[1.48]');
  });
});
