'use client';

import { ArrowRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { upsertMilestoneAction, upsertTaskAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import type {
  MilestoneRow,
  MilestoneStatus,
  TaskRow,
  TaskStatus,
  TeamRosterMember,
  Visibility,
} from '@/types/database';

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

  const visible = <T extends { visibility?: Visibility }>(rows: T[]) =>
    meetingMode ? rows.filter((r) => r.visibility !== 'team_internal') : rows;
  const shown = visible(tasks);
  const committed = shown.filter((t) => t.status !== 'backlog');
  const backlog = shown.filter((t) => t.status === 'backlog');
  const promote = onPromoteFromBacklog ?? ((id: string) => run(() => upsertTaskAction({ id, status: 'todo' })));
  const owner = (id: string | null) => roster.find((m) => m.id === id)?.full_name;
  const visibleMilestones = visible(milestones);

  const row = (t: TaskRow, extra: React.ReactNode) => (
    <li
      key={t.id}
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 transition-colors duration-[120ms] ${
        t.visibility === 'team_internal' ? 'internal-row' : 'hover:bg-row-hover'
      }`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="break-words text-[13.5px] leading-[1.55] text-ink-primary">{t.title}</p>
        {owner(t.owner_id) || t.due_date ? (
          <p className="caption tabular-nums">{[owner(t.owner_id), t.due_date].filter(Boolean).join(' · ')}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {t.status === 'backlog' ? null : <CarryOverBadge count={t.carry_over_count} />}
        {t.visibility === 'team_internal' ? <InternalBadge /> : null}
        {extra}
      </div>
    </li>
  );

  return (
    <div className="space-y-5">
      <ActionError message={error} />

      <section className="card overflow-hidden">
        <header className="card-head">
          <h2 className="section-title">Milestones</h2>
          <span className="caption tabular-nums">{visibleMilestones.length} รายการ</span>
        </header>
        <ul className="divide-y divide-border-subtle">
          {visibleMilestones.map((m) => (
            <li
              key={m.id}
              className={`flex flex-wrap items-center gap-3 px-5 py-3 transition-colors duration-[120ms] ${
                m.visibility === 'team_internal' ? 'internal-row' : 'hover:bg-row-hover'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="break-words text-[13.5px] font-medium leading-[1.5] text-ink-primary">{m.title}</p>
                <div className="flex max-w-[260px] items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-inset" aria-hidden>
                    <span
                      className={`progress-fill block h-full rounded-full ${m.progress_percent >= 100 ? 'bg-ok-dot' : 'bg-accent'}`}
                      style={{ width: `${Math.max(0, Math.min(100, m.progress_percent))}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11.5px] tabular-nums text-ink-secondary">{m.progress_percent}%</span>
                </div>
              </div>
              <span className="caption tabular-nums">{m.target_date ?? ''}</span>
              {editable ? (
                <select
                  className="input !min-h-8 !w-auto !py-1 text-[12px]"
                  aria-label={`สถานะ ${m.title}`}
                  value={m.status}
                  disabled={pending}
                  onChange={(e) =>
                    run(() =>
                      upsertMilestoneAction({
                        id: m.id,
                        workstream_id: m.workstream_id,
                        title: m.title,
                        status: e.target.value as MilestoneStatus,
                      }),
                    )
                  }
                >
                  {Object.entries(STATUS_LABELS.milestone).map(([v, s]) => (
                    <option key={v} value={v}>{s.label}</option>
                  ))}
                </select>
              ) : (
                <StatusPill domain="milestone" value={m.status} />
              )}
            </li>
          ))}
          {visibleMilestones.length === 0 ? <li className="caption px-5 py-5 text-center">ยังไม่มี Milestone</li> : null}
        </ul>
        {editable && workstreamId ? (
          <form
            className="flex flex-wrap gap-2 border-t border-border-subtle bg-row-hover/60 px-5 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem('milestone') as HTMLInputElement;
              run(
                () => upsertMilestoneAction({ workstream_id: workstreamId, title: milestone }),
                () => {
                  setMilestone('');
                  input.blur();
                },
              );
            }}
          >
            <input
              name="milestone"
              className="input min-w-48 flex-1"
              aria-label="ชื่อ Milestone ใหม่"
              placeholder="เพิ่ม Milestone ใหม่…"
              value={milestone}
              onChange={(e) => setMilestone(e.target.value)}
            />
            <button className="btn btn-sm" disabled={pending || !milestone.trim()}>
              <Plus size={14} strokeWidth={1.6} aria-hidden />
              เพิ่ม
            </button>
          </form>
        ) : null}
      </section>

      <section className="card overflow-hidden">
        <header className="card-head">
          <h2 className="section-title">งานสัปดาห์นี้ (Committed)</h2>
          <span className="caption tabular-nums">{committed.length} งาน</span>
        </header>
        <ul className="divide-y divide-border-subtle">
          {committed.map((t) =>
            row(
              t,
              editable ? (
                <select
                  className="input !min-h-8 !w-auto !py-1 text-[12px]"
                  aria-label={`สถานะ ${t.title}`}
                  value={t.status}
                  disabled={pending}
                  onChange={(e) => run(() => upsertTaskAction({ id: t.id, status: e.target.value as TaskStatus }))}
                >
                  {Object.entries(STATUS_LABELS.task).map(([v, s]) => (
                    <option key={v} value={v}>{s.label}</option>
                  ))}
                </select>
              ) : (
                <StatusPill domain="task" value={t.status} />
              ),
            ),
          )}
          {committed.length === 0 ? <li className="caption px-5 py-5 text-center">ยังไม่มีงานที่วางแผนในสัปดาห์นี้</li> : null}
        </ul>
      </section>

      <section className="overflow-hidden rounded-[18px] border border-dashed border-border-strong bg-surface/70">
        <header className="card-head border-border-default">
          <h2 className="section-title text-ink-secondary">Backlog</h2>
          <span className="caption tabular-nums">{backlog.length} งาน</span>
        </header>
        <ul className="divide-y divide-border-subtle">
          {backlog.map((t) =>
            row(
              t,
              editable ? (
                <button type="button" className="btn btn-sm btn-pill" disabled={pending} onClick={() => promote(t.id)}>
                  ดึงเข้าสัปดาห์นี้
                  <ArrowRight size={13} strokeWidth={1.65} aria-hidden />
                </button>
              ) : null,
            ),
          )}
          {backlog.length === 0 ? <li className="caption px-6 py-6 text-center">{MICROCOPY.emptyBacklog}</li> : null}
        </ul>
      </section>

      {editable && workstreamId ? (
        <form
          className="card grid gap-2.5 bg-subtle/40 p-4 sm:grid-cols-[1fr_auto_auto_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => upsertTaskAction({ workstream_id: workstreamId, title, status, visibility }), () => setTitle(''));
          }}
        >
          <input
            className="input"
            aria-label="ชื่องานใหม่"
            placeholder="เพิ่มงานใหม่ (ห้ามระบุจำนวนเงิน)…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <select
            className="input !w-auto"
            aria-label="สถานะงานใหม่"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
          >
            <option value="todo">{STATUS_LABELS.task.todo.label}</option>
            <option value="in_progress">{STATUS_LABELS.task.in_progress.label}</option>
            <option value="backlog">Backlog</option>
          </select>
          <VisibilitySelect value={visibility} onChange={setVisibility} />
          <button className="btn btn-primary" disabled={pending || !title.trim()}>
            <Plus size={14} strokeWidth={1.7} aria-hidden />
            เพิ่มงาน
          </button>
        </form>
      ) : null}
    </div>
  );
}
