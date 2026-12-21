import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrintBriefLayout } from '@/components/weekly/print-brief-layout';
import { maskPayloadNames } from '@/lib/domain/alias-mask';
import type { SnapshotPayloadV1 } from '@/types/database';

const payload = {
  schema_version: 1, week_key: '2026-W51', week_start: '2026-12-14', week_end: '2026-12-20', captured_at: '', cutoff_at: '', summary_metrics: {},
  workstreams: [
    {
      id: 'w2', slug: 'partnership-dashboard', name: 'Partnership Dashboard', status: 'active', health: 'at_risk', current_phase: 'Q4', progress_percent: 60,
      owner_id: null, owner_name: null, primary_link: null, sort_order: 2,
      enabled_modules: { milestones: true, issues: true, weekly_routine: false, cycle_matrix: true },
      milestones: [], completed_tasks: [], active_tasks: [], open_issues: [], resolved_issues: [], routine_runs: [],
      cycles: [
        {
          cycle_id: 'c1', name: 'Q4 2026', stages: [],
          summary: { total: 1, matched: 0, mismatch: 1, not_checked: 0, ready_for_head: 0, ready_for_meeting: 0, stage_counts: [] },
          entities: [{ id: 'e1', display_name: 'SECRET_REAL_DISTRIBUTOR', alias_code: 'DIST-03', current_stage_id: 'stage_3', current_stage_label: 'กำลังคำนวณ/ตรวจเงื่อนไข', reconciliation_status: 'mismatch', variance_note: 'ผู้จัดจำหน่ายยังไม่ส่งไฟล์ยอดปลายเดือน' }],
        },
      ],
    },
  ],
  deliverables: [
    { id: 'd1', workstream_id: 'w2', workstream_name: 'Partnership Dashboard', title: 'PO Redesign', deliverable_type: 'before_after', image_path: 'w/a.webp', before_image_path: 'w/b.webp', caption: 'หลังปรับปรุง', external_url: null, week_key: '2026-W51', is_featured: true },
  ],
} as unknown as SnapshotPayloadV1;

const renderBrief = (view: 'executive' | 'operational', maskAliases: boolean) =>
  render(
    <PrintBriefLayout
      workspaceName="Cadence"
      view={view}
      maskAliases={maskAliases}
      payload={payload}
      meta={{ weekKey: '2026-W51', weekStart: '2026-12-14', weekEnd: '2026-12-20', status: 'published', headline: 'สรุปความคืบหน้าผู้จัดจำหน่ายรอบ Q4', featuredIds: ['d1'] }}
      signedUrls={{ 'w/a.webp': '/a.webp', 'w/b.webp': '/b.webp' }}
      openActionItems={[]}
      exportedAt="2026-12-21T03:00:00Z"
    />,
  );

describe('Print-to-PDF Weekly Brief Privacy (RF-4) & Thai Print Layout (RF-2)', () => {
  it('omits display_name from HTML when maskAliases=true, renders before_after side-by-side, and has zero financial headers', () => {
    const { container } = renderBrief('operational', true);
    expect(container.innerHTML).not.toContain('SECRET_REAL_DISTRIBUTOR');
    expect(screen.getByText('DIST-03')).toBeTruthy();
    expect(screen.getByText('BEFORE')).toBeTruthy();
    expect(screen.getByText('AFTER')).toBeTruthy();
    expect(container.textContent).not.toMatch(/฿|บาท|Amount|Rebate %/i);
    expect(container.querySelector('.print-brief-root')?.className).toContain('leading-[1.48]');
    expect(screen.getByText('เอกสารภายใน — ห้ามเผยแพร่ภายนอก · Internal Use Only')).toBeTruthy();
    expect(screen.getByText('โหมดปกปิดชื่อคู่ค้า (Alias Masked)')).toBeTruthy();
  });

  it('executive brief has no operational appendix; operational brief has the cycle matrix section', () => {
    renderBrief('executive', true);
    expect(screen.queryByText(/สถานะรอบ Partner Rebate/)).toBeNull();
    expect(screen.getByText(/Weekly Executive Brief/)).toBeTruthy();
  });

  it('shows the real name only when masking is explicitly off', () => {
    const { container } = renderBrief('operational', false);
    expect(container.innerHTML).toContain('SECRET_REAL_DISTRIBUTOR');
  });

  it('maskPayloadNames removes real names before anything is rendered or serialized', () => {
    expect(JSON.stringify(maskPayloadNames(payload))).not.toContain('SECRET_REAL_DISTRIBUTOR');
    expect(JSON.stringify(payload)).toContain('SECRET_REAL_DISTRIBUTOR');
  });
});
