'use client';

import Link from 'next/link';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { EditorialCard } from '@/components/ui/editorial-card';
import { EmptyState } from '@/components/ui/empty-state';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { MICROCOPY } from '@/lib/domain/glossary';
import { computeIssueAgeDays } from '@/lib/domain/iso-week';
import type { ActionItemRow, IssueRow, TeamRosterMember } from '@/types/database';
import { ActionItemList } from './action-item-list';

const RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const;

export function BlockersHubView({
  actionItems,
  issues,
  workstreams,
  roster,
  canEdit,
}: {
  actionItems: ActionItemRow[];
  issues: IssueRow[];
  workstreams: Array<{ id: string; name: string; slug: string }>;
  roster: TeamRosterMember[];
  canEdit: boolean;
}) {
  const { meetingMode } = useMeetingMode();
  const open = actionItems.filter((a) => a.status === 'open');
  const rows = issues
    .filter((i) => i.status !== 'resolved' && !(meetingMode && i.visibility === 'team_internal'))
    .sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.opened_at.localeCompare(b.opened_at));

  return (
    <div className="space-y-6">
      <EditorialCard title={`รายการติดตามจากผู้บริหาร (${open.length})`}>
        {open.length ? <ActionItemList items={open} workstreams={workstreams} canEdit={canEdit} /> : <EmptyState title={MICROCOPY.noActionItems} />}
      </EditorialCard>
      <section className="space-y-2">
        <h2 className="section-title">ปัญหาติดขัดทุกโปรเจกต์ ({rows.length})</h2>
        {rows.length === 0 ? <EmptyState title={MICROCOPY.noBlockers} /> : (
          <div className="card overflow-x-auto">
            <table className="table">
              <thead><tr><th>ปัญหา</th><th>โปรเจกต์</th><th>ระดับ</th><th>สถานะ</th><th>รอ / อายุ</th><th>ผู้รับผิดชอบ</th></tr></thead>
              <tbody>
                {rows.map((i) => {
                  const ws = workstreams.find((w) => w.id === i.workstream_id);
                  return (
                    <tr key={i.id} className={i.visibility === 'team_internal' ? 'internal-row' : ''}>
                      <td className="min-w-56">
                        <span className="break-words">{i.title}</span> <CarryOverBadge count={i.carry_over_count} />
                        {i.visibility === 'team_internal' ? <InternalBadge /> : null}
                      </td>
                      <td>{ws ? <Link className="link" href={`/workstreams/${ws.slug}`}>{ws.name}</Link> : null}</td>
                      <td><StatusPill domain="severity" value={i.severity} /></td>
                      <td><StatusPill domain="issue" value={i.status} /></td>
                      <td><BlockerAgePill ageDays={computeIssueAgeDays(i.opened_at)} waitingOn={i.waiting_on} /></td>
                      <td>{roster.find((m) => m.id === i.owner_id)?.full_name ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
