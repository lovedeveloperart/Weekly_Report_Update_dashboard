'use client';

import { Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { EmptyState } from '@/components/ui/empty-state';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { ensureRoutineRunAction, updateRoutineRunAction } from '@/lib/actions/routines';
import { upsertIssueAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import { routineHistory } from '@/lib/domain/live-payload';
import type { RoutineRunRow, RoutineRunStatus, RoutineTemplateRow, StepState } from '@/types/database';
import { RoutineConsistencyStrip } from './routine-consistency-strip';
import { RoutineTemplateDrawer } from './routine-template-drawer';

const fromTemplate = (t: RoutineTemplateRow): StepState[] =>
  t.steps.map((s) => ({
    step_id: s.id,
    order: s.order,
    title: s.title,
    is_required: s.is_required,
    checked: false,
    checked_at: null,
    checked_by: null,
  }));

export function WeeklyRoutineTab({
  workstreamId,
  template,
  runs12w,
  currentWeekKey,
  canEdit,
}: {
  workstreamId: string;
  template: RoutineTemplateRow | null;
  runs12w: RoutineRunRow[];
  currentWeekKey: string;
  canEdit: boolean;
}) {
  const { meetingMode } = useMeetingMode();
  const editable = canEdit && !meetingMode;
  const [week, setWeek] = useState(currentWeekKey);
  const [editingTemplate, setEditingTemplate] = useState(false);
  const { run: act, error, pending } = useAction();

  const runs = meetingMode ? runs12w.filter((r) => r.visibility !== 'team_internal') : runs12w;
  const run = runs.find((r) => r.week_key === week && r.template_id === template?.id);
  const [notes, setNotes] = useState(run?.notes ?? '');
  useEffect(() => setNotes(run?.notes ?? ''), [run?.id, run?.notes]);

  if (!template) return <EmptyState title="ยังไม่มี Routine Template สำหรับโปรเจกต์นี้" />;

  const steps = [...(run?.step_states ?? fromTemplate(template))].sort((a, b) => a.order - b.order);
  const doneCount = steps.filter((s) => s.checked).length;
  const status: RoutineRunStatus = run?.status ?? 'pending';
  const save = (next: { status?: RoutineRunStatus; step_states?: StepState[] }) =>
    act(() => updateRoutineRunAction({ id: run!.id, status: next.status ?? status, notes, step_states: next.step_states }));

  return (
    <div className="space-y-5">
      <div className="card space-y-2.5 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-ink-secondary">ความสม่ำเสมอ 12 สัปดาห์ล่าสุด</h2>
          <span className="caption">คลิกช่องเพื่อเปิดดูรอบย้อนหลัง</span>
        </div>
        <RoutineConsistencyStrip
          history12w={routineHistory(runs, template.id, currentWeekKey)}
          activeWeekKey={week}
          onSelectWeek={setWeek}
        />
      </div>

      <ActionError message={error} />

      <section className="card overflow-hidden">
        <header className="card-head">
          <div className="space-y-0.5">
            <h2 className="section-title">
              {template.name}{' '}
              <span className="ml-1 font-mono text-[13px] font-medium tabular-nums text-ink-tertiary">{week}</span>
            </h2>
            <p className="caption tabular-nums">เสร็จแล้ว {doneCount}/{steps.length} ขั้นตอน</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {run?.visibility === 'team_internal' ? <InternalBadge /> : null}
            <StatusPill domain="routine" value={status} />
            {editable ? (
              <button type="button" className="btn btn-sm" onClick={() => setEditingTemplate(true)}>
                <Settings2 size={14} strokeWidth={1.6} aria-hidden />
                แก้ไขขั้นตอน
              </button>
            ) : null}
          </div>
        </header>

        <div className="card-body space-y-4">
          {!run && editable && week === currentWeekKey ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending}
              onClick={() => act(() => ensureRoutineRunAction(template.id, currentWeekKey))}
            >
              เริ่มบันทึกสัปดาห์นี้
            </button>
          ) : null}

          <ul className="divide-y divide-border-subtle overflow-hidden rounded-[14px] border border-border-default">
            {steps.map((s) => (
              <li key={s.step_id}>
                <label
                  className={`flex items-start gap-3 px-4 py-3.5 text-[13.5px] leading-[1.55] transition-colors ${
                    editable && run && !pending ? 'cursor-pointer hover:bg-row-hover' : 'cursor-default'
                  } ${s.checked ? 'bg-row-hover/50 text-ink-tertiary' : 'text-ink-primary'}`}
                >
                  <input
                    type="checkbox"
                    className="routine-check mt-1 size-4 shrink-0 accent-[var(--accent-primary)]"
                    checked={s.checked}
                    disabled={!editable || !run || pending}
                    onChange={(e) =>
                      save({
                        step_states: steps.map((x) =>
                          x.step_id === s.step_id
                            ? { ...x, checked: e.target.checked, checked_at: e.target.checked ? new Date().toISOString() : null }
                            : x,
                        ),
                      })
                    }
                  />
                  <span className={s.checked ? 'line-through decoration-border-strong' : ''}>{s.title}</span>
                </label>
              </li>
            ))}
          </ul>

          {editable && run ? (
            <div className="space-y-3 border-t border-border-subtle pt-4">
              <label className="block">
                <span className="label">หมายเหตุ (จำเป็นเมื่อมีประเด็นหรือข้ามรอบ — ห้ามระบุจำนวนเงิน)</span>
                <textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-primary btn-sm btn-pill" disabled={pending} onClick={() => save({ status: 'completed' })}>
                  เรียบร้อย
                </button>
                <button type="button" className="btn btn-warn btn-sm btn-pill" disabled={pending} onClick={() => save({ status: 'completed_with_issues' })}>
                  เสร็จ (มีประเด็น)
                </button>
                <button type="button" className="btn btn-sm btn-pill" disabled={pending} onClick={() => save({ status: 'skipped' })}>
                  ข้ามรอบ
                </button>
                <button type="button" className="btn btn-ghost btn-sm btn-pill" disabled={pending} onClick={() => save({ status: 'pending' })}>
                  บันทึกไว้ก่อน
                </button>
                {status === 'completed_with_issues' && run.notes ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-pill ml-auto"
                    disabled={pending}
                    onClick={() =>
                      act(() =>
                        upsertIssueAction({
                          workstream_id: workstreamId,
                          title: run.notes.slice(0, 200),
                          category: 'data_quality',
                          severity: 'medium',
                        }),
                      )
                    }
                  >
                    สร้าง Issue ติดตามต่อ
                  </button>
                ) : null}
              </div>
            </div>
          ) : run?.notes ? (
            <p className="max-w-[68ch] rounded-[12px] border border-border-subtle bg-subtle/50 px-4 py-3 text-[13.5px] leading-[1.65] text-ink-secondary">
              {run.notes}
            </p>
          ) : null}
        </div>
      </section>

      {editingTemplate ? (
        <RoutineTemplateDrawer
          template={template}
          pendingRunId={runs.find((r) => r.week_key === currentWeekKey && r.status === 'pending')?.id}
          onClose={() => setEditingTemplate(false)}
        />
      ) : null}
    </div>
  );
}
