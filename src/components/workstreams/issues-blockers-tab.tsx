'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { upsertIssueAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { computeIssueAgeDays } from '@/lib/domain/iso-week';
import type { IssueCategory, IssueRow, IssueSeverity, TeamRosterMember, Visibility } from '@/types/database';

const options = (map: Record<string, { label: string }>) =>
  Object.entries(map).map(([v, s]) => <option key={v} value={v}>{s.label}</option>);

export function IssuesBlockersTab({
  issues,
  roster,
  canEdit,
  workstreamId,
}: {
  issues: IssueRow[];
  roster: TeamRosterMember[];
  canEdit: boolean;
  workstreamId?: string;
}) {
  const { meetingMode } = useMeetingMode();
  const { run, error, pending } = useAction();
  const editable = canEdit && !meetingMode;
  const [status, setStatus] = useState('unresolved');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [resolving, setResolving] = useState<IssueRow | null>(null);
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState({
    title: '',
    category: 'dependency' as IssueCategory,
    severity: 'medium' as IssueSeverity,
    waiting_on: '',
    visibility: 'leadership_visible' as Visibility,
  });

  const rows = issues.filter(
    (i) =>
      !(meetingMode && i.visibility === 'team_internal') &&
      (status === 'all' || (status === 'unresolved' ? i.status !== 'resolved' : i.status === status)) &&
      (category === 'all' || i.category === category) &&
      (severity === 'all' || i.severity === severity),
  );

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <select className="input !min-h-8 !w-auto !py-1 text-[12.5px]" aria-label="กรองสถานะ" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="unresolved">ยังไม่แก้</option>
          <option value="all">ทุกสถานะ</option>
          {options(STATUS_LABELS.issue)}
        </select>
        <select className="input !min-h-8 !w-auto !py-1 text-[12.5px]" aria-label="กรองประเภท" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">ทุกประเภท</option>
          {options(STATUS_LABELS.category)}
        </select>
        <select className="input !min-h-8 !w-auto !py-1 text-[12.5px]" aria-label="กรองระดับ" value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="all">ทุกระดับ</option>
          {options(STATUS_LABELS.severity)}
        </select>
        <span className="caption ml-auto tabular-nums">{rows.length} รายการ</span>
      </div>

      <ActionError message={resolving ? '' : error} />

      {rows.length === 0 ? (
        <EmptyState title={MICROCOPY.noBlockers} />
      ) : (
        <ul className="card divide-y divide-border-subtle overflow-hidden">
          {rows.map((i) => (
            <li
              key={i.id}
              className={`space-y-2 px-5 py-3.5 transition-colors duration-[120ms] ${
                i.visibility === 'team_internal' ? 'internal-row' : 'hover:bg-row-hover'
              }`}
            >
              <div className="flex flex-wrap items-start gap-2 leading-[1.55]">
                <p className="min-w-0 flex-1 break-words text-[13.5px] font-medium text-ink-primary">{i.title}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <CarryOverBadge count={i.carry_over_count} />
                  {i.visibility === 'team_internal' ? <InternalBadge /> : null}
                  <StatusPill domain="severity" value={i.severity} />
                  <StatusPill domain="issue" value={i.status} />
                </div>
              </div>
              <div className="caption flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border-default bg-subtle px-2.5 py-[2px] text-[11.5px] text-ink-secondary">
                  {STATUS_LABELS.category[i.category].label}
                </span>
                {i.status === 'resolved' ? (
                  <span className="text-ink-secondary">{i.resolution_note}</span>
                ) : (
                  <BlockerAgePill ageDays={computeIssueAgeDays(i.opened_at)} waitingOn={i.waiting_on} />
                )}
                <span>{roster.find((m) => m.id === i.owner_id)?.full_name}</span>
                {editable && i.status !== 'resolved' ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-pill ml-auto"
                    onClick={() => {
                      setNote('');
                      setResolving(i);
                    }}
                  >
                    ปิดปัญหา
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editable && workstreamId ? (
        <form
          className="card space-y-2.5 bg-subtle/40 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => upsertIssueAction({ workstream_id: workstreamId, ...draft }),
              () => setDraft({ ...draft, title: '', waiting_on: '' }),
            );
          }}
        >
          <div className="grid gap-2.5 sm:grid-cols-[1fr_180px]">
            <input
              className="input"
              aria-label="ปัญหาใหม่"
              placeholder="ปัญหาใหม่ (ห้ามระบุจำนวนเงิน)…"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <input
              className="input"
              aria-label="รอใคร"
              placeholder="รอใคร เช่น IT"
              value={draft.waiting_on}
              onChange={(e) => setDraft({ ...draft, waiting_on: e.target.value })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className="input !w-auto" aria-label="ประเภท" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as IssueCategory })}>
              {options(STATUS_LABELS.category)}
            </select>
            <select className="input !w-auto" aria-label="ระดับ" value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value as IssueSeverity })}>
              {options(STATUS_LABELS.severity)}
            </select>
            <select className="input !w-auto" aria-label="การมองเห็น" value={draft.visibility} onChange={(e) => setDraft({ ...draft, visibility: e.target.value as Visibility })}>
              <option value="leadership_visible">{MICROCOPY.leadership}</option>
              <option value="team_internal">{MICROCOPY.internal}</option>
            </select>
            <button className="btn btn-primary ml-auto" disabled={pending || !draft.title.trim()}>
              <Plus size={14} strokeWidth={1.7} aria-hidden />
              เพิ่มปัญหา
            </button>
          </div>
        </form>
      ) : null}

      {resolving ? (
        <Modal title={`ปิดปัญหา: ${resolving.title}`} onClose={() => setResolving(null)}>
          <div className="space-y-4">
            <label className="block">
              <span className="label">แก้อย่างไร (resolution note)</span>
              <textarea
                className="input min-h-24"
                placeholder="อธิบายวิธีแก้ไขหรือข้อสรุป…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                autoFocus
              />
            </label>
            <ActionError message={error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setResolving(null)}>ยกเลิก</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending || !note.trim()}
                onClick={() =>
                  run(
                    () => upsertIssueAction({ id: resolving.id, status: 'resolved', resolution_note: note }),
                    () => setResolving(null),
                  )
                }
              >
                บันทึกและปิด
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
