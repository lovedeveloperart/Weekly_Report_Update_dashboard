'use client';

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
  t.steps.map((s) => ({ step_id: s.id, order: s.order, title: s.title, is_required: s.is_required, checked: false, checked_at: null, checked_by: null }));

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
  const status: RoutineRunStatus = run?.status ?? 'pending';
  const save = (next: { status?: RoutineRunStatus; step_states?: StepState[] }) =>
    act(() => updateRoutineRunAction({ id: run!.id, status: next.status ?? status, notes, step_states: next.step_states }));

  return (
    <div className="space-y-4">
      <div className="card card-body">
        <p className="eyebrow mb-2">12-week routine consistency</p>
        <RoutineConsistencyStrip history12w={routineHistory(runs, template.id, currentWeekKey)} activeWeekKey={week} onSelectWeek={setWeek} />
      </div>
      <ActionError message={error} />
      <section className="card">
        <header className="card-head">
          <h2 className="section-title">{template.name} · <span className="font-mono tabular-nums">{week}</span></h2>
          <div className="flex items-center gap-2">
            {run?.visibility === 'team_internal' ? <InternalBadge /> : null}
            <StatusPill domain="routine" value={status} />
            {editable ? <button type="button" className="btn btn-sm" onClick={() => setEditingTemplate(true)}>แก้ไขขั้นตอน</button> : null}
          </div>
        </header>
        <div className="card-body space-y-3">
          {!run && editable && week === currentWeekKey ? (
            <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => act(() => ensureRoutineRunAction(template.id, currentWeekKey))}>เริ่มบันทึกสัปดาห์นี้</button>
          ) : null}
          <ul className="space-y-1.5">
            {steps.map((s) => (
              <li key={s.step_id}>
                <label className="flex items-start gap-2 text-[13px] leading-[1.55]">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={s.checked}
                    disabled={!editable || !run || pending}
                    onChange={(e) => save({ step_states: steps.map((x) => (x.step_id === s.step_id ? { ...x, checked: e.target.checked, checked_at: e.target.checked ? new Date().toISOString() : null } : x)) })}
                  />
                  <span>{s.title}</span>
                </label>
              </li>
            ))}
          </ul>
          {editable && run ? (
            <>
              <label className="block"><span className="label">หมายเหตุ (จำเป็นเมื่อมีประเด็นหรือข้ามรอบ — ห้ามระบุจำนวนเงิน)</span>
                <textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => save({ status: 'completed' })}>เรียบร้อย</button>
                <button type="button" className="btn btn-sm" disabled={pending} onClick={() => save({ status: 'completed_with_issues' })}>เสร็จ (มีประเด็น)</button>
                <button type="button" className="btn btn-sm" disabled={pending} onClick={() => save({ status: 'skipped' })}>ข้ามรอบ</button>
                <button type="button" className="btn btn-sm" disabled={pending} onClick={() => save({ status: 'pending' })}>บันทึกไว้ก่อน</button>
                {status === 'completed_with_issues' && run.notes ? (
                  <button type="button" className="btn btn-sm" disabled={pending} onClick={() => act(() => upsertIssueAction({ workstream_id: workstreamId, title: run.notes.slice(0, 200), category: 'data_quality', severity: 'medium' }))}>สร้าง Issue ติดตามต่อ</button>
                ) : null}
              </div>
            </>
          ) : run?.notes ? (
            <p className="max-w-[68ch] leading-[1.65]">{run.notes}</p>
          ) : null}
        </div>
      </section>
      {editingTemplate ? (
        <RoutineTemplateDrawer template={template} pendingRunId={runs.find((r) => r.week_key === currentWeekKey && r.status === 'pending')?.id} onClose={() => setEditingTemplate(false)} />
      ) : null}
    </div>
  );
}
