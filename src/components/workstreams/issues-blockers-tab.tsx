'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { Issue, IssueCategory, IssueSeverity, IssueStatus, TeamRosterMember, Visibility } from '@/types/database';
import { upsertIssueAction } from '@/lib/actions/workstreams';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { formatShortDate } from '@/lib/domain/datetime';
import { computeIssueAgeDays } from '@/lib/domain/iso-week';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { Button } from '@/components/ui/button';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner, Field, compactInputClass, inputClass, textareaClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';

type TabIssue = Pick<
  Issue,
  'id' | 'title' | 'status' | 'severity' | 'category' | 'waiting_on' | 'opened_at' | 'carry_over_count' | 'visibility' | 'resolution_note' | 'resolved_at' | 'owner_id' | 'description'
>;

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const WAITING_ON = ['IT', 'Distributor', 'Procurement User', 'Internal'];

/** Issues & blockers of one workstream (§5.3D): waiting-on chips, Bangkok age, resolve with a note. */
export function IssuesBlockersTab({
  workstreamId,
  issues,
  roster,
  canEdit,
  now = new Date(),
}: {
  workstreamId: string;
  issues: TabIssue[];
  roster: TeamRosterMember[];
  canEdit: boolean;
  now?: Date;
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const editing = canEdit && !meetingMode;
  // Default: everything still unresolved (open + in progress); pills narrow to one status.
  const [status, setStatus] = useState<IssueStatus | 'unresolved'>('unresolved');
  const [category, setCategory] = useState<IssueCategory | 'all'>('all');
  const [severity, setSeverity] = useState<IssueSeverity | 'all'>('all');
  const [resolving, setResolving] = useState<TabIssue | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const names = Object.fromEntries(roster.map((m) => [m.id, m.full_name]));

  const visible = issues.filter((i) => !(meetingMode && i.visibility === 'team_internal'));
  const count = (s: IssueStatus) => visible.filter((i) => i.status === s).length;
  const shown = visible
    .filter((i) => (status === 'unresolved' ? i.status !== 'resolved' : i.status === status) && (category === 'all' || i.category === category) && (severity === 'all' || i.severity === severity))
    .map((i) => ({ ...i, age: computeIssueAgeDays(i.opened_at, now) }))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.age - a.age);

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error ?? 'บันทึกไม่สำเร็จ');
      after?.();
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['open', 'in_progress', 'resolved'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(status === s ? 'unresolved' : s)}
            className={cx(
              'rounded-[6px] border px-2.5 py-1 text-[12.5px] leading-[1.45]',
              status === s ? 'border-accent bg-accent-tint font-medium text-accent' : 'border-border-default text-ink-secondary hover:bg-row-hover',
            )}
          >
            {STATUS_LABELS.issue[s]} (<span className="tabular-nums">{count(s)}</span>)
          </button>
        ))}
        <select aria-label="หมวดหมู่" className={compactInputClass} value={category} onChange={(e) => setCategory(e.target.value as IssueCategory | 'all')}>
          <option value="all">ทุกหมวดหมู่</option>
          {(Object.keys(STATUS_LABELS.issueCategory) as IssueCategory[]).map((c) => (
            <option key={c} value={c}>
              {STATUS_LABELS.issueCategory[c]}
            </option>
          ))}
        </select>
        <select aria-label="Severity" className={compactInputClass} value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity | 'all')}>
          <option value="all">ทุก Severity</option>
          {(['critical', 'high', 'medium', 'low'] as const).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS.issueSeverity[s]}
            </option>
          ))}
        </select>
        {editing ? (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setAdding(true)}>
            <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> แจ้งปัญหา / Blocker
          </Button>
        ) : null}
      </div>

      {error ? <ErrorBanner>{error}</ErrorBanner> : null}

      {shown.length === 0 ? (
        <EmptyState title={status === 'unresolved' ? MICROCOPY.noOpenBlockers : 'ไม่มีรายการตามตัวกรอง'} />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((i) => (
            <li
              key={i.id}
              className={cx(
                'flex flex-wrap items-start gap-x-4 gap-y-2 rounded-[8px] border bg-surface px-4 py-3',
                i.visibility === 'team_internal' ? 'border-dashed border-internal-border bg-internal-bg' : 'border-border-default',
              )}
            >
              <div className="flex w-[150px] shrink-0 flex-col gap-1.5">
                <StatusPill domain="issueSeverity" value={i.severity} />
                {editing && i.status !== 'resolved' ? (
                  <select
                    aria-label={`สถานะของ ${i.title}`}
                    className={compactInputClass}
                    value={i.status}
                    disabled={pending}
                    onChange={(e) => act(() => upsertIssueAction({ id: i.id, workstream_id: workstreamId, status: e.target.value as IssueStatus }))}
                  >
                    <option value="open">{STATUS_LABELS.issue.open}</option>
                    <option value="in_progress">{STATUS_LABELS.issue.in_progress}</option>
                  </select>
                ) : (
                  <StatusPill domain="issue" value={i.status} />
                )}
              </div>
              <div className="min-w-[240px] flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium leading-[1.55] text-ink-primary">
                  {i.title}
                  {i.visibility === 'team_internal' ? <StatusPill domain="visibilityBadge" value="team_internal" /> : null}
                </p>
                <p className="text-[12px] leading-[1.45] text-ink-tertiary">
                  {STATUS_LABELS.issueCategory[i.category as IssueCategory]}
                  {i.owner_id && names[i.owner_id] ? ` · ${names[i.owner_id]}` : ''}
                </p>
                {i.status === 'resolved' ? (
                  <p className="mt-1 max-w-[68ch] text-[13px] leading-[1.6] text-ok-ink">
                    แก้ไขแล้ว{i.resolved_at ? ` ${formatShortDate(i.resolved_at)}` : ''}: {i.resolution_note || '—'}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col items-start gap-1.5">
                {i.status !== 'resolved' ? <BlockerAgePill ageDays={i.age} waitingOn={i.waiting_on} /> : null}
                {i.status !== 'resolved' ? <CarryOverBadge count={i.carry_over_count} /> : null}
              </div>
              {editing && i.status !== 'resolved' ? (
                <Button size="sm" onClick={() => setResolving(i)}>
                  Resolve
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {resolving ? (
        <ResolveModal
          issue={resolving}
          busy={pending}
          onClose={() => setResolving(null)}
          onSave={(note) => act(() => upsertIssueAction({ id: resolving.id, workstream_id: workstreamId, status: 'resolved', resolution_note: note }), () => setResolving(null))}
        />
      ) : null}
      {adding ? (
        <IssueForm
          workstreamId={workstreamId}
          roster={roster}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function ResolveModal({ issue, busy, onClose, onSave }: { issue: TabIssue; busy: boolean; onClose: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      title={`แก้ไขแล้ว: ${issue.title}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => {
              if (!note.trim()) return setError('กรุณาบันทึกวิธีแก้ไขสั้นๆ');
              onSave(note.trim());
            }}
          >
            บันทึกการแก้ไข
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="วิธีแก้ไข (Resolution note)" htmlFor="res-note">
          <textarea id="res-note" rows={3} className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}

function IssueForm({ workstreamId, roster, onClose, onSaved }: { workstreamId: string; roster: TeamRosterMember[]; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('dependency');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [waitingOn, setWaitingOn] = useState('IT');
  const [ownerId, setOwnerId] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const res = await upsertIssueAction({
      workstream_id: workstreamId,
      title,
      description,
      category,
      severity,
      waiting_on: waitingOn || null,
      owner_id: ownerId || null,
      visibility,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title="แจ้งปัญหา / Blocker"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={save} disabled={busy || !title.trim()}>
            บันทึก
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="หัวข้อ" htmlFor="iss-title">
          <input id="iss-title" className={inputClass} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="รายละเอียด" htmlFor="iss-desc" hint="ห้ามระบุจำนวนเงินหรือยอดซื้อ">
          <textarea id="iss-desc" rows={3} className={textareaClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="หมวดหมู่" htmlFor="iss-cat">
            <select id="iss-cat" className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
              {(Object.keys(STATUS_LABELS.issueCategory) as IssueCategory[]).map((c) => (
                <option key={c} value={c}>
                  {STATUS_LABELS.issueCategory[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Severity" htmlFor="iss-sev">
            <select id="iss-sev" className={inputClass} value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity)}>
              {(['low', 'medium', 'high', 'critical'] as const).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS.issueSeverity[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="รอใคร (Waiting on)" htmlFor="iss-wait">
            <input id="iss-wait" list="waiting-on-options" className={inputClass} value={waitingOn} maxLength={80} onChange={(e) => setWaitingOn(e.target.value)} />
            <datalist id="waiting-on-options">
              {WAITING_ON.map((w) => (
                <option key={w} value={w} />
              ))}
            </datalist>
          </Field>
          <Field label="ผู้รับผิดชอบ" htmlFor="iss-owner">
            <select id="iss-owner" className={inputClass} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">—</option>
              {roster.filter((m) => m.is_active && m.role !== 'viewer').map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="mb-1 text-[12.5px] font-medium leading-[1.45] text-ink-secondary">การมองเห็น</legend>
          {(['leadership_visible', 'team_internal'] as const).map((v) => (
            <label key={v} className="flex items-center gap-1.5 text-[13px] leading-[1.45]">
              <input type="radio" name="iss-vis" checked={visibility === v} onChange={() => setVisibility(v)} className="accent-[var(--accent-primary)]" />
              {STATUS_LABELS.visibilityForm[v]}
            </label>
          ))}
        </fieldset>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
