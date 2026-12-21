'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Flag } from 'lucide-react';
import type { ActionItem, Issue, IssueSeverity, TeamRosterMember } from '@/types/database';
import { resolveActionItemAction } from '@/lib/actions/comments-actions';
import { MICROCOPY } from '@/lib/domain/glossary';
import { computeIssueAgeDays } from '@/lib/domain/iso-week';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { Button } from '@/components/ui/button';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { EditorialCard } from '@/components/ui/editorial-card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner, Segmented, compactInputClass } from '@/components/ui/field';
import { StatusPill } from '@/components/ui/status-pill';

export type HubActionItem = Pick<
  ActionItem,
  'id' | 'title' | 'raised_by_label' | 'owner_id' | 'due_week' | 'status' | 'workstream_id' | 'snapshot_id' | 'created_at'
> & { origin_week_key?: string | null };
export type HubIssue = Pick<
  Issue,
  'id' | 'workstream_id' | 'title' | 'severity' | 'status' | 'waiting_on' | 'opened_at' | 'carry_over_count' | 'visibility' | 'owner_id' | 'category'
>;

const SEVERITY_RANK: Record<IssueSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const th = 'whitespace-nowrap px-3.5 text-[11px] font-semibold text-ink-secondary';
const td = 'px-3.5 py-2.5 align-top';

/** /blockers: leadership follow-up Action Items, then cross-workstream blockers (severity, then age). */
export function BlockersHubView({
  actionItems,
  issues,
  workstreams,
  roster,
  canEdit,
  now = new Date(),
}: {
  actionItems: HubActionItem[];
  issues: HubIssue[];
  workstreams: { id: string; name: string; slug: string }[];
  roster: TeamRosterMember[];
  canEdit: boolean;
  now?: Date;
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const editing = canEdit && !meetingMode;
  const [statusFilter, setStatusFilter] = useState<'open' | 'done' | 'all'>('open');
  const [wsFilter, setWsFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ws = Object.fromEntries(workstreams.map((w) => [w.id, w]));
  const names = Object.fromEntries(roster.map((m) => [m.id, m.full_name]));

  const items = actionItems
    .filter((a) => (statusFilter === 'all' || a.status === statusFilter) && (wsFilter === 'all' || a.workstream_id === wsFilter))
    .sort((a, b) => (a.status === b.status ? a.created_at.localeCompare(b.created_at) : a.status === 'open' ? -1 : 1));

  const blockers = issues
    .filter((i) => !(meetingMode && i.visibility === 'team_internal') && (wsFilter === 'all' || i.workstream_id === wsFilter))
    .map((i) => ({ ...i, age: computeIssueAgeDays(i.opened_at, now) }))
    .sort((a, b) => SEVERITY_RANK[a.severity as IssueSeverity] - SEVERITY_RANK[b.severity as IssueSeverity] || b.age - a.age);

  const resolve = (id: string) =>
    startTransition(async () => {
      setError(null);
      const res = await resolveActionItemAction({ id });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="กรอง Workstream" className={compactInputClass} value={wsFilter} onChange={(e) => setWsFilter(e.target.value)}>
          <option value="all">ทุก Workstream</option>
          {workstreams.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      {error ? <ErrorBanner>{error}</ErrorBanner> : null}

      <EditorialCard
        eyebrow="Follow-up"
        title="รายการติดตามจากผู้บริหาร (Action Items)"
        bodyClassName="p-0"
        actions={
          <Segmented
            label="สถานะรายการติดตาม"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'open', label: 'รอติดตาม' },
              { value: 'done', label: 'ดำเนินการแล้ว' },
              { value: 'all', label: 'ทั้งหมด' },
            ]}
          />
        }
      >
        {items.length === 0 ? (
          <div className="p-4">
            <EmptyState title={statusFilter === 'open' ? MICROCOPY.noOpenFollowups : 'ไม่มีรายการตามตัวกรอง'} icon={Flag} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Action Items" className="w-full min-w-[760px] border-collapse text-left">
              <thead className="bg-subtle">
                <tr className="h-9 border-b border-border-default">
                  <th className={th}>รายการ</th>
                  <th className={th}>ยกมาจาก</th>
                  <th className={th}>Workstream</th>
                  <th className={th}>ผู้รับผิดชอบ</th>
                  <th className={th}>กำหนด</th>
                  <th className={th}>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id} className="border-b border-border-subtle hover:bg-row-hover">
                    <td className={`${td} text-[13.5px] leading-[1.55] text-ink-primary`}>
                      {a.title}
                      <span className="block text-[12px] text-ink-tertiary">{a.raised_by_label}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap font-mono text-[12px] tabular-nums text-ink-secondary`}>{a.origin_week_key ? `จาก ${a.origin_week_key.slice(5)}` : '—'}</td>
                    <td className={`${td} text-[13px] text-ink-secondary`}>{a.workstream_id ? (ws[a.workstream_id]?.name ?? '—') : '—'}</td>
                    <td className={`${td} text-[13px] text-ink-secondary`}>{a.owner_id ? (names[a.owner_id] ?? '—') : '—'}</td>
                    <td className={`${td} whitespace-nowrap font-mono text-[12px] tabular-nums text-ink-secondary`}>{a.due_week ?? '—'}</td>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        <StatusPill domain="actionItem" value={a.status} />
                        {editing && a.status === 'open' ? (
                          <Button size="sm" disabled={pending} onClick={() => resolve(a.id)}>
                            <Check size={14} strokeWidth={1.5} aria-hidden="true" /> ปิดรายการ
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EditorialCard>

      <EditorialCard eyebrow="Blockers" title="ประเด็นติดขัดทุกโปรเจกต์ (รอใคร · ค้างกี่วัน)" bodyClassName="p-0">
        {blockers.length === 0 ? (
          <div className="p-4">
            <EmptyState title={MICROCOPY.noOpenBlockers} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Blockers" className="w-full min-w-[820px] border-collapse text-left">
              <thead className="bg-subtle">
                <tr className="h-9 border-b border-border-default">
                  <th className={th}>ประเด็น</th>
                  <th className={th}>Workstream</th>
                  <th className={th}>Severity</th>
                  <th className={th}>รอใคร · ค้างกี่วัน</th>
                  <th className={th}>ผู้รับผิดชอบ</th>
                  <th className={th}>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {blockers.map((i) => (
                  <tr key={i.id} className="border-b border-border-subtle hover:bg-row-hover">
                    <td className={`${td} text-[13.5px] leading-[1.55] text-ink-primary`}>
                      <span className="flex flex-wrap items-center gap-2">
                        {i.title}
                        <CarryOverBadge count={i.carry_over_count} />
                        {i.visibility === 'team_internal' ? <StatusPill domain="visibilityBadge" value="team_internal" /> : null}
                      </span>
                    </td>
                    <td className={`${td} text-[13px]`}>
                      {ws[i.workstream_id] ? (
                        <Link href={`/workstreams/${ws[i.workstream_id].slug}`} className="text-accent hover:underline">
                          {ws[i.workstream_id].name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={td}>
                      <StatusPill domain="issueSeverity" value={i.severity} />
                    </td>
                    <td className={td}>
                      <BlockerAgePill ageDays={i.age} waitingOn={i.waiting_on} />
                    </td>
                    <td className={`${td} text-[13px] text-ink-secondary`}>{i.owner_id ? (names[i.owner_id] ?? '—') : '—'}</td>
                    <td className={td}>
                      <StatusPill domain="issue" value={i.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EditorialCard>
    </div>
  );
}
