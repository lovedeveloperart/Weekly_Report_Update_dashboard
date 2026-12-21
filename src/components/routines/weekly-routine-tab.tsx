'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ListChecks, Plus, RefreshCw } from 'lucide-react';
import type { RoutineRun, RoutineRunStatus, RoutineStepState, RoutineTemplate } from '@/types/database';
import { ensureRoutineRunAction, syncPendingRunWithTemplateAction, updateRoutineRunAction } from '@/lib/actions/routines';
import { upsertIssueAction } from '@/lib/actions/workstreams';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import { formatWeekLabel, recentWeekKeys } from '@/lib/domain/iso-week';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { EditorialCard } from '@/components/ui/editorial-card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner, compactInputClass, textareaClass } from '@/components/ui/field';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';
import { RoutineConsistencyStrip, type HistoryCell } from './routine-consistency-strip';
import { RoutineTemplateDrawer } from './routine-template-drawer';

const thaiShortDate = (iso: string) =>
  new Intl.DateTimeFormat('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(iso));

/**
 * Weekly Routine Log (§5.3E). Admin/editor auto-ensure this week's run; viewers and Meeting Mode are
 * read-only and never write (a missing run is shown as a virtual pending placeholder).
 */
export function WeeklyRoutineTab({
  workstreamId,
  template,
  runs12w,
  currentWeekKey,
  canEdit,
  names = {},
}: {
  workstreamId: string;
  template: RoutineTemplate | null;
  runs12w: RoutineRun[];
  currentWeekKey: string;
  canEdit: boolean;
  names?: Record<string, string>;
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const editing = canEdit && !meetingMode;
  const [selectedWeek, setSelectedWeek] = useState(currentWeekKey);
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [pending, startTransition] = useTransition();
  const ensured = useRef(false);

  const runs = useMemo(
    () => runs12w.filter((r) => !(meetingMode && r.visibility === 'team_internal') && (!template || r.template_id === template.id)),
    [runs12w, meetingMode, template],
  );
  const byWeek = useMemo(() => new Map(runs.map((r) => [r.week_key, r])), [runs]);
  const currentRun = byWeek.get(currentWeekKey);

  useEffect(() => {
    if (!editing || !template?.is_active || currentRun || ensured.current) return;
    ensured.current = true;
    void ensureRoutineRunAction({ template_id: template.id, week_key: currentWeekKey }).then((res) => {
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  }, [editing, template, currentRun, currentWeekKey, router]);

  const history: HistoryCell[] = recentWeekKeys(currentWeekKey, 12).map((wk) => ({
    week_key: wk,
    status: byWeek.get(wk)?.status ?? (wk === currentWeekKey && template?.is_active ? 'pending' : null),
  }));

  if (!template) {
    return <EmptyState title="ยังไม่มี Routine Template สำหรับ Workstream นี้" icon={ListChecks} />;
  }

  const run = byWeek.get(selectedWeek);
  const virtualSteps: RoutineStepState[] = [...template.steps]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ step_id: s.id, order: s.order, title: s.title, is_required: s.is_required ?? true, checked: false, checked_at: null, checked_by: null }));
  const steps = run ? [...run.step_states].sort((a, b) => a.order - b.order) : selectedWeek === currentWeekKey ? virtualSteps : [];
  const done = steps.filter((s) => s.checked).length;
  const runEditable = editing && Boolean(run);
  const templateDiffers =
    run?.status === 'pending' && JSON.stringify(run.step_states.map((s) => [s.step_id, s.title])) !== JSON.stringify(virtualSteps.map((s) => [s.step_id, s.title]));

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? 'บันทึกไม่สำเร็จ');
      else router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <EditorialCard
        eyebrow="Weekly Routine"
        title={template.name}
        actions={
          editing ? (
            <Button size="sm" onClick={() => setDrawer(true)}>
              แก้ไขขั้นตอน Template
            </Button>
          ) : null
        }
      >
        <RoutineConsistencyStrip history12w={history} activeWeekKey={selectedWeek} onSelectWeek={setSelectedWeek} />
      </EditorialCard>

      <section
        className={cx(
          'rounded-[8px] border bg-surface',
          run?.status === 'completed_with_issues' ? 'border-warn-border' : 'border-border-default',
          run?.visibility === 'team_internal' && 'border-dashed border-internal-border',
        )}
      >
        <header
          className={cx(
            'flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3',
            run?.status === 'completed_with_issues' && 'bg-warn-bg',
          )}
        >
          <div>
            <p className="eyebrow-en">Active run</p>
            <p className="font-mono text-[13px] font-medium tabular-nums text-ink-primary">{formatWeekLabel(selectedWeek)}</p>
          </div>
          {runEditable ? (
            <label className="flex items-center gap-2 text-[12.5px] leading-[1.45] text-ink-secondary">
              Status
              <select
                className={compactInputClass}
                value={run!.status}
                disabled={pending}
                onChange={(e) => {
                  const status = e.target.value as RoutineRunStatus;
                  if ((status === 'completed_with_issues' || status === 'skipped') && run!.notes.trim().length < 5) {
                    setError('กรุณาบันทึกหมายเหตุอย่างน้อย 5 ตัวอักษรก่อนเลือกสถานะนี้');
                    return;
                  }
                  act(() => updateRoutineRunAction({ id: run!.id, status }));
                }}
              >
                {(['pending', 'completed', 'completed_with_issues', 'skipped'] as const).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS.routine[s]}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <StatusPill domain="routine" value={run?.status ?? 'pending'} />
          )}
        </header>

        <div className="flex flex-col gap-4 px-5 py-4">
          {templateDiffers && editing ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-accent-border bg-accent-tint px-3 py-2 text-[12.5px] leading-[1.5] text-accent">
              Template มีการเปลี่ยนแปลงหลังสร้างรอบนี้
              <Button size="sm" onClick={() => act(() => syncPendingRunWithTemplateAction({ run_id: run!.id }))}>
                <RefreshCw size={14} strokeWidth={1.5} aria-hidden="true" /> อัปเดตขั้นตอนให้ตรง Template
              </Button>
            </div>
          ) : null}

          {steps.length === 0 ? (
            <p className="text-[13px] leading-[1.6] text-ink-tertiary">ไม่มีบันทึก Routine ในสัปดาห์นี้</p>
          ) : (
            <>
              {!run ? (
                <p className="text-[13px] leading-[1.6] text-ink-tertiary tabular-nums">{`รอดำเนินการ · ${done}/${steps.length} ขั้นตอน`}</p>
              ) : null}
              <ol className="flex flex-col divide-y divide-border-subtle">
                {steps.map((s) => (
                  <li key={s.step_id} className="flex items-start gap-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={s.title}
                      checked={s.checked}
                      disabled={!runEditable || pending}
                      onChange={(e) => act(() => updateRoutineRunAction({ id: run!.id, step: { step_id: s.step_id, checked: e.target.checked } }))}
                      className="mt-1 size-4 shrink-0 accent-[var(--accent-primary)]"
                    />
                    <span className="min-w-0 flex-1 text-[13.5px] leading-[1.55] text-ink-primary">
                      <span className="mr-1 font-mono text-[12px] tabular-nums text-ink-tertiary">{s.order}.</span>
                      {s.title}
                      {!s.is_required ? <span className="ml-1.5 text-[12px] text-ink-tertiary">(ไม่บังคับ)</span> : null}
                    </span>
                    {s.checked && s.checked_at ? (
                      <span className="flex shrink-0 items-center gap-1 text-[12px] leading-[1.45] text-ok-ink">
                        <Check size={12} strokeWidth={1.5} aria-hidden="true" />
                        {s.checked_by && names[s.checked_by] ? `${names[s.checked_by]} · ` : ''}
                        <span className="tabular-nums">{thaiShortDate(s.checked_at)}</span>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </>
          )}

          {run ? (
            <RunNotes
              key={run.id}
              initial={run.notes}
              editable={runEditable}
              busy={pending}
              onSave={(notes) => act(() => updateRoutineRunAction({ id: run.id, notes }))}
            />
          ) : null}

          {editing && run?.status === 'completed_with_issues' ? (
            <Button
              size="sm"
              className="self-end"
              disabled={pending}
              onClick={() =>
                act(async () => {
                  const res = await upsertIssueAction({
                    workstream_id: workstreamId,
                    title: `Routine ${run.week_key}: ${run.notes.slice(0, 120)}`,
                    description: run.notes,
                    category: 'data_quality',
                    severity: 'medium',
                    waiting_on: 'Internal',
                    visibility: run.visibility as 'team_internal' | 'leadership_visible',
                  });
                  return res;
                })
              }
            >
              <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> สร้าง Issue ติดตามต่อ
            </Button>
          ) : null}
          {error ? <ErrorBanner>{error}</ErrorBanner> : null}
        </div>
      </section>

      {drawer ? (
        <RoutineTemplateDrawer
          template={template}
          onClose={() => setDrawer(false)}
          onSaved={() => {
            setDrawer(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function RunNotes({ initial, editable, busy, onSave }: { initial: string; editable: boolean; busy: boolean; onSave: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="run-notes" className="eyebrow-en">
        Anomaly / run notes
      </label>
      <p className="text-[12px] leading-[1.45] text-ink-tertiary">บังคับกรอกเมื่อ &quot;เสร็จ (มีประเด็น)&quot; หรือ &quot;ข้ามรอบ&quot;</p>
      {editable ? (
        <>
          <textarea id="run-notes" rows={3} className={textareaClass} value={value} onChange={(e) => setValue(e.target.value)} />
          <Button size="sm" className="self-end" disabled={busy || value === initial} onClick={() => onSave(value)}>
            บันทึกหมายเหตุ
          </Button>
        </>
      ) : (
        <p id="run-notes" className="max-w-[68ch] whitespace-pre-wrap text-[13.5px] leading-[1.65] text-ink-secondary">
          {initial || '—'}
        </p>
      )}
    </div>
  );
}
