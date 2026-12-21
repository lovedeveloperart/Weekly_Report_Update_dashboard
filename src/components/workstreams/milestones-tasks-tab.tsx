'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Plus } from 'lucide-react';
import type { Milestone, Task, TaskStatus, TeamRosterMember, Visibility, WorkstreamStatus } from '@/types/database';
import { upsertMilestoneAction, upsertTaskAction } from '@/lib/actions/workstreams';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { formatShortDate } from '@/lib/domain/datetime';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { EditorialCard } from '@/components/ui/editorial-card';
import { ErrorBanner, Field, compactInputClass, inputClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';

type TabTask = Pick<Task, 'id' | 'title' | 'status' | 'carry_over_count' | 'visibility'> &
  Partial<Pick<Task, 'milestone_id' | 'owner_id' | 'due_date' | 'description'>>;
type TabMilestone = Pick<Milestone, 'id' | 'title' | 'status' | 'progress_percent'> & Partial<Pick<Milestone, 'target_date' | 'visibility' | 'sort_order' | 'manual_progress'>>;

const ACTIVE: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done'];
const STATUS_ORDER: Record<string, number> = { blocked: 0, in_progress: 1, todo: 2, done: 3 };
const th = 'whitespace-nowrap px-3.5 text-[11px] font-semibold text-ink-secondary';

/**
 * Milestones roadmap + committed weekly tasks, structurally separated from the Backlog (§5.3C).
 * Backlog rows never show carry-over badges; "ดึงเข้าสัปดาห์นี้" moves them to `todo`.
 */
export function MilestonesTasksTab({
  workstreamId,
  workstreamStatus = 'active',
  milestones,
  tasks,
  roster,
  canEdit,
  onPromoteFromBacklog,
}: {
  workstreamId: string;
  workstreamStatus?: WorkstreamStatus;
  milestones: TabMilestone[];
  tasks: TabTask[];
  roster: TeamRosterMember[];
  canEdit: boolean;
  onPromoteFromBacklog?: (taskId: string) => void;
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const editing = canEdit && !meetingMode;
  const [adding, setAdding] = useState<'task' | 'backlog' | 'milestone' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const names = Object.fromEntries(roster.map((m) => [m.id, m.full_name]));
  const carries = workstreamStatus !== 'archived';

  const visible = tasks.filter((t) => !(meetingMode && t.visibility === 'team_internal'));
  const committed = visible
    .filter((t) => ACTIVE.includes(t.status as TaskStatus))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.carry_over_count - a.carry_over_count);
  const backlog = visible.filter((t) => t.status === 'backlog');
  const ms = milestones
    .filter((m) => !(meetingMode && m.visibility === 'team_internal'))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const msTitle = Object.fromEntries(ms.map((m) => [m.id, m.title]));

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? 'บันทึกไม่สำเร็จ');
      else router.refresh();
    });

  const promote = (id: string) =>
    onPromoteFromBacklog ? onPromoteFromBacklog(id) : act(() => upsertTaskAction({ id, workstream_id: workstreamId, status: 'todo' }));

  return (
    <div className="flex flex-col gap-5">
      <EditorialCard
        eyebrow="Milestones roadmap"
        title={`แผนงานหลัก (${ms.length})`}
        actions={
          editing ? (
            <Button size="sm" onClick={() => setAdding('milestone')}>
              <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> เพิ่ม Milestone
            </Button>
          ) : null
        }
      >
        {ms.length === 0 ? (
          <p className="text-[13px] text-ink-tertiary">ยังไม่มี Milestone</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {ms.map((m) => (
              <li key={m.id} className={cx('rounded-[6px] border px-3.5 py-2.5', m.visibility === 'team_internal' ? 'border-dashed border-internal-border bg-internal-bg' : 'border-border-default')}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13.5px] font-medium leading-[1.5] text-ink-primary">{m.title}</p>
                  <StatusPill domain="milestone" value={m.status} />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-inset">
                    <span className="block h-full bg-accent" style={{ width: `${m.progress_percent}%` }} />
                  </span>
                  <span className="font-mono text-[12px] tabular-nums text-ink-secondary">{m.progress_percent}%</span>
                  {m.target_date ? <span className="text-[12px] tabular-nums text-ink-tertiary">{formatShortDate(`${m.target_date}T12:00:00+07:00`)}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </EditorialCard>

      {error ? <ErrorBanner>{error}</ErrorBanner> : null}

      <EditorialCard
        eyebrow="Current week & committed tasks"
        title={`งานสัปดาห์นี้ (${committed.length})`}
        bodyClassName="p-0"
        actions={
          editing ? (
            <Button size="sm" onClick={() => setAdding('task')}>
              <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> เพิ่มงานสัปดาห์นี้
            </Button>
          ) : null
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-subtle">
              <tr className="h-9 border-b border-border-default">
                <th className={th}>สถานะ</th>
                <th className={th}>งาน & Milestone</th>
                <th className={th}>ผู้รับผิดชอบ</th>
                <th className={th}>กำหนด</th>
                <th className={th}>Carry-over</th>
              </tr>
            </thead>
            <tbody>
              {committed.map((t) => (
                <tr key={t.id} className={cx('border-b border-border-subtle hover:bg-row-hover', t.visibility === 'team_internal' && 'bg-internal-bg')}>
                  <td className="px-3.5 py-2.5 align-top">
                    {editing ? (
                      <select
                        aria-label={`สถานะของ ${t.title}`}
                        className={compactInputClass}
                        value={t.status}
                        disabled={pending}
                        onChange={(e) => act(() => upsertTaskAction({ id: t.id, workstream_id: workstreamId, status: e.target.value as TaskStatus }))}
                      >
                        {(['todo', 'in_progress', 'blocked', 'done', 'backlog'] as const).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABELS.task[s]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <StatusPill domain="task" value={t.status} />
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 align-top">
                    <span className={cx('flex flex-wrap items-center gap-2 text-[13.5px] leading-[1.55]', t.status === 'done' ? 'text-ink-tertiary' : 'text-ink-primary')}>
                      {t.title}
                      {t.visibility === 'team_internal' ? <StatusPill domain="visibilityBadge" value="team_internal" /> : null}
                    </span>
                    {t.milestone_id && msTitle[t.milestone_id] ? <span className="block text-[12px] text-ink-tertiary">{msTitle[t.milestone_id]}</span> : null}
                  </td>
                  <td className="px-3.5 py-2.5 align-top text-[13px] text-ink-secondary">{t.owner_id ? (names[t.owner_id] ?? '—') : '—'}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 align-top text-[13px] tabular-nums text-ink-secondary">
                    {t.due_date ? formatShortDate(`${t.due_date}T12:00:00+07:00`) : '—'}
                  </td>
                  <td className="px-3.5 py-2.5 align-top">{carries && t.status !== 'done' ? <CarryOverBadge count={t.carry_over_count} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {committed.length === 0 ? <p className="px-4 py-6 text-center text-[13px] text-ink-tertiary">ยังไม่มีงานในสัปดาห์นี้</p> : null}
        </div>
      </EditorialCard>

      <section aria-label="Backlog — แผนงานอนาคต" className="rounded-[8px] border border-border-default bg-row-hover">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3">
          <div>
            <p className="eyebrow-en">Backlog</p>
            <h2 className="text-[15px] font-semibold leading-[1.4] text-ink-primary">
              แผนงานอนาคต ({backlog.length} รายการ · ไม่นับ carry-over รอบสัปดาห์)
            </h2>
          </div>
          {editing ? (
            <Button size="sm" onClick={() => setAdding('backlog')}>
              <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> เพิ่ม Backlog
            </Button>
          ) : null}
        </header>
        <div className="px-5 py-3">
          {backlog.length === 0 ? (
            <p className="text-[13px] leading-[1.6] text-ink-tertiary">{MICROCOPY.emptyBacklog}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle">
              {backlog.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-2">
                  <StatusPill domain="task" value="backlog" />
                  <span className="min-w-0 flex-1 text-[13.5px] leading-[1.55] text-ink-secondary">
                    {t.title}
                    {t.milestone_id && msTitle[t.milestone_id] ? <span className="text-ink-tertiary"> · {msTitle[t.milestone_id]}</span> : null}
                  </span>
                  {t.visibility === 'team_internal' ? <StatusPill domain="visibilityBadge" value="team_internal" /> : null}
                  {editing ? (
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => promote(t.id)}>
                      ดึงเข้าสัปดาห์นี้ <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {adding === 'milestone' ? (
        <MilestoneForm workstreamId={workstreamId} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); router.refresh(); }} />
      ) : adding ? (
        <TaskForm
          workstreamId={workstreamId}
          milestones={ms}
          roster={roster}
          initialStatus={adding === 'backlog' ? 'backlog' : 'todo'}
          onClose={() => setAdding(null)}
          onSaved={() => {
            setAdding(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function VisibilityRadios({ value, onChange, name }: { value: Visibility; onChange: (v: Visibility) => void; name: string }) {
  return (
    <fieldset className="flex flex-wrap gap-4">
      <legend className="mb-1 text-[12.5px] font-medium leading-[1.45] text-ink-secondary">การมองเห็น</legend>
      {(['leadership_visible', 'team_internal'] as const).map((v) => (
        <label key={v} className="flex items-center gap-1.5 text-[13px] leading-[1.45]">
          <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} className="accent-[var(--accent-primary)]" />
          {STATUS_LABELS.visibilityForm[v]}
        </label>
      ))}
    </fieldset>
  );
}

function TaskForm({
  workstreamId,
  milestones,
  roster,
  initialStatus,
  onClose,
  onSaved,
}: {
  workstreamId: string;
  milestones: TabMilestone[];
  roster: TeamRosterMember[];
  initialStatus: TaskStatus;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<TaskStatus>(initialStatus);
  const [milestoneId, setMilestoneId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [due, setDue] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const res = await upsertTaskAction({
      workstream_id: workstreamId,
      title,
      status,
      milestone_id: milestoneId || null,
      owner_id: ownerId || null,
      due_date: due || null,
      visibility,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title={initialStatus === 'backlog' ? 'เพิ่มงานใน Backlog' : 'เพิ่มงานสัปดาห์นี้'}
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
        <Field label="ชื่องาน" htmlFor="task-title">
          <input id="task-title" className={inputClass} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="สถานะ" htmlFor="task-status">
            <select id="task-status" className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {(['backlog', 'todo', 'in_progress', 'blocked', 'done'] as const).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS.task[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Milestone" htmlFor="task-ms">
            <select id="task-ms" className={inputClass} value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
              <option value="">—</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ผู้รับผิดชอบ" htmlFor="task-owner">
            <select id="task-owner" className={inputClass} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">—</option>
              {roster.filter((m) => m.is_active && m.role !== 'viewer').map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="กำหนดส่ง" htmlFor="task-due">
            <input id="task-due" type="date" className={inputClass} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <VisibilityRadios value={visibility} onChange={setVisibility} name="task-vis" />
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}

function MilestoneForm({ workstreamId, onClose, onSaved }: { workstreamId: string; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const res = await upsertMilestoneAction({ workstream_id: workstreamId, title, target_date: target || null, visibility });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title="เพิ่ม Milestone"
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
        <Field label="ชื่อ Milestone" htmlFor="ms-title" hint="ความคืบหน้าคำนวณอัตโนมัติจากงานที่ผูกกับ Milestone นี้">
          <input id="ms-title" className={inputClass} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="วันเป้าหมาย" htmlFor="ms-target">
          <input id="ms-target" type="date" className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
        <VisibilityRadios value={visibility} onChange={setVisibility} name="ms-vis" />
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
