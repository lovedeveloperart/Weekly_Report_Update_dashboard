'use client';

import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { upsertMilestoneAction, upsertTaskAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import type { MilestoneRow, MilestoneStatus, TaskRow, TaskStatus, TeamRosterMember, Visibility } from '@/types/database';

function VisibilitySelect({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return (
    <select className="input !w-auto" aria-label="การมองเห็น" value={value} onChange={(e) => onChange(e.target.value as Visibility)}>
      <option value="leadership_visible">{MICROCOPY.leadership}</option>
      <option value="team_internal">{MICROCOPY.internal}</option>
    </select>
  );
}

export function MilestonesTasksTab({
  milestones,
  tasks,
  roster,
  canEdit,
  onPromoteFromBacklog,
  workstreamId,
}: {
  milestones: MilestoneRow[];
  tasks: TaskRow[];
  roster: TeamRosterMember[];
  canEdit: boolean;
  onPromoteFromBacklog?: (taskId: string) => void;
  workstreamId?: string;
}) {
  const { meetingMode } = useMeetingMode();
  const { run, error, pending } = useAction();
  const editable = canEdit && !meetingMode;
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [milestone, setMilestone] = useState('');

  const visible = <T extends { visibility?: Visibility }>(rows: T[]) => (meetingMode ? rows.filter((r) => r.visibility !== 'team_internal') : rows);
  const shown = visible(tasks);
  const committed = shown.filter((t) => t.status !== 'backlog');
  const backlog = shown.filter((t) => t.status === 'backlog');
  const promote = onPromoteFromBacklog ?? ((id: string) => run(() => upsertTaskAction({ id, status: 'todo' })));
  const owner = (id: string | null) => roster.find((m) => m.id === id)?.full_name;

  const row = (t: TaskRow, extra: React.ReactNode) => (
    <li key={t.id} className={`flex flex-wrap items-center gap-2 py-2 ${t.visibility === 'team_internal' ? 'internal-row pl-2' : ''}`}>
      <span className="min-w-0 flex-1 break-words leading-[1.6]">{t.title}</span>
      {t.status === 'backlog' ? null : <CarryOverBadge count={t.carry_over_count} />}
      {t.visibility === 'team_internal' ? <InternalBadge /> : null}
      <span className="caption">{[owner(t.owner_id), t.due_date].filter(Boolean).join(' · ')}</span>
      {extra}
    </li>
  );

  return (
    <div className="space-y-4">
      <ActionError message={error} />
      <section className="card">
        <header className="card-head"><h2 className="section-title">Milestones</h2></header>
        <ul className="card-body divide-y divide-border-subtle !py-1">
          {visible(milestones).map((m) => (
            <li key={m.id} className={`flex flex-wrap items-center gap-2 py-2 ${m.visibility === 'team_internal' ? 'internal-row pl-2' : ''}`}>
              <span className="min-w-0 flex-1 break-words leading-[1.6]">{m.title}</span>
              <span className="caption tabular-nums">{m.target_date ?? ''} · {m.progress_percent}%</span>
              {editable ? (
                <select className="input !w-auto" aria-label={`สถานะ ${m.title}`} value={m.status} disabled={pending}
                  onChange={(e) => run(() => upsertMilestoneAction({ id: m.id, workstream_id: m.workstream_id, title: m.title, status: e.target.value as MilestoneStatus }))}>
                  {Object.entries(STATUS_LABELS.milestone).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
                </select>
              ) : <StatusPill domain="milestone" value={m.status} />}
            </li>
          ))}
          {visible(milestones).length === 0 ? <li className="caption py-2">ยังไม่มี Milestone</li> : null}
        </ul>
        {editable && workstreamId ? (
          <form className="flex gap-2 border-t border-border-subtle px-5 py-3" onSubmit={(e) => {
            e.preventDefault();
            const input = e.currentTarget.elements.namedItem('milestone') as HTMLInputElement;
            run(() => upsertMilestoneAction({ workstream_id: workstreamId, title: milestone }), () => { setMilestone(''); input.blur(); });
          }}>
            <input name="milestone" className="input" aria-label="ชื่อ Milestone ใหม่" placeholder="Milestone ใหม่" value={milestone} onChange={(e) => setMilestone(e.target.value)} />
            <button className="btn btn-sm" disabled={pending || !milestone.trim()}>เพิ่ม</button>
          </form>
        ) : null}
      </section>

      <section className="card">
        <header className="card-head"><h2 className="section-title">งานสัปดาห์นี้ (Committed)</h2></header>
        <ul className="card-body divide-y divide-border-subtle !py-1">
          {committed.map((t) =>
            row(t, editable ? (
              <select className="input !w-auto" aria-label={`สถานะ ${t.title}`} value={t.status} disabled={pending}
                onChange={(e) => run(() => upsertTaskAction({ id: t.id, status: e.target.value as TaskStatus }))}>
                {Object.entries(STATUS_LABELS.task).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
              </select>
            ) : <StatusPill domain="task" value={t.status} />))}
          {committed.length === 0 ? <li className="caption py-2">ยังไม่มีงาน</li> : null}
        </ul>
      </section>

      <section className="rounded-[8px] border border-dashed border-border-strong bg-row-hover">
        <header className="card-head"><h2 className="section-title">Backlog ({backlog.length})</h2></header>
        <ul className="divide-y divide-border-subtle px-5 py-1">
          {backlog.map((t) =>
            row(t, editable ? (
              <button type="button" className="btn btn-sm" disabled={pending} onClick={() => promote(t.id)}>
                ดึงเข้าสัปดาห์นี้ <ArrowRight size={13} strokeWidth={1.5} aria-hidden />
              </button>
            ) : null))}
          {backlog.length === 0 ? <li className="caption py-2">{MICROCOPY.emptyBacklog}</li> : null}
        </ul>
      </section>

      {editable && workstreamId ? (
        <form className="card card-body flex flex-wrap gap-2" onSubmit={(e) => {
          e.preventDefault();
          run(() => upsertTaskAction({ workstream_id: workstreamId, title, status, visibility }), () => setTitle(''));
        }}>
          <input className="input min-w-56 flex-1" aria-label="ชื่องานใหม่" placeholder="งานใหม่ (ห้ามระบุจำนวนเงิน)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select className="input !w-auto" aria-label="สถานะงานใหม่" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            <option value="todo">{STATUS_LABELS.task.todo.label}</option>
            <option value="in_progress">{STATUS_LABELS.task.in_progress.label}</option>
            <option value="backlog">Backlog</option>
          </select>
          <VisibilitySelect value={visibility} onChange={setVisibility} />
          <button className="btn btn-primary btn-sm" disabled={pending || !title.trim()}>เพิ่มงาน</button>
        </form>
      ) : null}
    </div>
  );
}
