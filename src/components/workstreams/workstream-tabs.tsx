'use client';

import { ArrowUpRight, ChevronDown, Settings2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CommentsThread } from '@/components/comments/comments-thread';
import { CycleMatrixTab, type MatrixCycle, type MatrixEntity } from '@/components/cycles/cycle-matrix-tab';
import { DeliverablesGallery, type GalleryItem } from '@/components/deliverables/deliverables-gallery';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { WeeklyRoutineTab } from '@/components/routines/weekly-routine-tab';
import { ActionError } from '@/components/ui/action-error';
import { StatusPill } from '@/components/ui/status-pill';
import { archiveWorkstreamAction, updateWorkstreamAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import type {
  CommentRow,
  IssueRow,
  MilestoneRow,
  ProfileRow,
  RoutineRunRow,
  RoutineTemplateRow,
  TaskRow,
  TeamRosterMember,
  WorkstreamHealth,
  WorkstreamRow,
} from '@/types/database';
import { IssuesBlockersTab } from './issues-blockers-tab';
import { MilestonesTasksTab } from './milestones-tasks-tab';

const MODULES = [
  ['milestones', 'Milestones & Tasks'],
  ['issues', 'Issues & Blockers'],
  ['weekly_routine', 'Weekly Routine'],
  ['cycle_matrix', 'Cycle Matrix'],
] as const;

function Settings({ workstream, isAdmin }: { workstream: WorkstreamRow; isAdmin: boolean }) {
  const { run, error, pending } = useAction();
  const [phase, setPhase] = useState(workstream.current_phase);
  const [progress, setProgress] = useState(String(workstream.progress_percent));
  const save = (patch: Parameters<typeof updateWorkstreamAction>[1]) => run(() => updateWorkstreamAction(workstream.id, patch));

  return (
    <details className="card overflow-hidden">
      <summary className="card-head cursor-pointer hover:bg-row-hover">
        <span className="flex items-center gap-2 text-[13.5px] font-semibold text-ink-primary">
          <Settings2 size={15} strokeWidth={1.6} aria-hidden className="text-ink-tertiary" />
          ตั้งค่าโปรเจกต์
        </span>
        <ChevronDown size={16} strokeWidth={1.6} aria-hidden className="disclosure-chevron text-ink-tertiary" />
      </summary>
      <div className="card-body space-y-4">
        <ActionError message={error} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[180px_1fr_110px_auto] lg:items-end">
          <label className="block">
            <span className="label">Health</span>
            <select
              className="input"
              value={workstream.health}
              disabled={pending}
              onChange={(e) => save({ health: e.target.value as WorkstreamHealth })}
            >
              {Object.entries(STATUS_LABELS.health).map(([v, s]) => (
                <option key={v} value={v}>{s.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Phase</span>
            <input className="input" value={phase} maxLength={120} onChange={(e) => setPhase(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">ความคืบหน้า %</span>
            <input
              className="input font-mono tabular-nums"
              type="number"
              min={0}
              max={100}
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() => save({ current_phase: phase, progress_percent: Math.round(Number(progress)) })}
          >
            บันทึก
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
          <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
            <legend className="label !mb-1.5">โมดูลที่เปิดใช้</legend>
            {MODULES.map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 text-ink-secondary hover:text-ink-primary">
                <input
                  type="checkbox"
                  className="accent-[var(--accent-primary)]"
                  checked={workstream.enabled_modules[key]}
                  disabled={pending}
                  onChange={(e) => save({ enabled_modules: { ...workstream.enabled_modules, [key]: e.target.checked } })}
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          {isAdmin && workstream.status !== 'archived' ? (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={pending}
              onClick={() => {
                if (window.confirm(`Archive "${workstream.name}" ?`)) run(() => archiveWorkstreamAction(workstream.id));
              }}
            >
              Archive โปรเจกต์
            </button>
          ) : null}
        </div>
      </div>
    </details>
  );
}

export interface WorkstreamTabsProps {
  workstream: WorkstreamRow;
  siblings: string[];
  milestones: MilestoneRow[];
  tasks: TaskRow[];
  issues: IssueRow[];
  deliverables: GalleryItem[];
  signedUrls: Record<string, string | null>;
  comments: CommentRow[];
  template: RoutineTemplateRow | null;
  runs: RoutineRunRow[];
  cycles: MatrixCycle[];
  entities: MatrixEntity[];
  roster: TeamRosterMember[];
  profile: Pick<ProfileRow, 'id' | 'role' | 'full_name'>;
  currentWeekKey: string;
}

export function WorkstreamTabs(props: WorkstreamTabsProps) {
  const { workstream: w, siblings, profile, roster } = props;
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const canEdit = profile.role !== 'viewer';
  const tabs = [['overview', 'Overview & Deliverables'] as const, ...MODULES.filter(([key]) => w.enabled_modules[key])];
  const [selected, setSelected] = useState<string>('overview');
  const active = tabs.some(([k]) => k === selected) ? selected : 'overview';

  useEffect(() => {
    if (!meetingMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[data-modal]') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      const wrap = <T,>(list: readonly T[], i: number) => list[(i + delta + list.length) % list.length];
      if (e.shiftKey) router.push(`/workstreams/${wrap(siblings, siblings.indexOf(w.slug))}`);
      else setSelected(wrap(tabs, tabs.findIndex(([k]) => k === active))[0]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <h1 className="page-title">{w.name}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill domain="health" value={w.health} />
              <StatusPill domain="workstream" value={w.status} />
              <span className="caption tabular-nums">
                {w.current_phase || '—'} · <strong className="font-mono text-ink-secondary">{w.progress_percent}%</strong>
              </span>
            </div>
          </div>
          {w.primary_link ? (
            <a className="btn btn-sm" href={w.primary_link} target="_blank" rel="noreferrer">
              เปิดลิงก์หลัก
              <ArrowUpRight size={14} strokeWidth={1.6} aria-hidden />
            </a>
          ) : null}
        </div>
      </header>

      {canEdit && !meetingMode ? (
        <Settings key={`${w.id}:${w.current_phase}:${w.progress_percent}`} workstream={w} isAdmin={profile.role === 'admin'} />
      ) : null}

      <div role="tablist" className="no-print flex gap-1 overflow-x-auto border-b border-border-default">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={active === key}
            onClick={() => setSelected(key)}
            className={`-mb-px shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[13px] leading-[1.45] transition-colors duration-[140ms] ${
              active === key
                ? 'border-accent font-semibold text-accent'
                : 'border-transparent text-ink-secondary hover:border-border-strong hover:text-ink-primary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div key={active} className="motion-panel">
      {active === 'overview' ? (
        <div className="space-y-5">
          {w.description ? (
            <p className="max-w-[72ch] text-[14px] leading-[1.65] text-ink-secondary">{w.description}</p>
          ) : null}
          <DeliverablesGallery
            deliverables={props.deliverables}
            signedUrls={props.signedUrls}
            workstreams={[{ id: w.id, name: w.name }]}
            defaultWorkstreamId={w.id}
            canEdit={canEdit}
            currentWeekKey={props.currentWeekKey}
          />
          <section className="card overflow-hidden">
            <header className="card-head">
              <h2 className="section-title">ความเห็น</h2>
              <span className="caption tabular-nums">{meetingMode ? props.comments.filter((c) => c.visibility !== 'team_internal').length : props.comments.length} ความเห็น</span>
            </header>
            <div className="card-body">
              <CommentsThread
                targetType="workstream"
                targetId={w.id}
                workstreamId={w.id}
                comments={props.comments}
                currentProfile={profile}
                roster={roster}
              />
            </div>
          </section>
        </div>
      ) : null}

      {active === 'milestones' ? (
        <MilestonesTasksTab
          workstreamId={w.id}
          milestones={props.milestones}
          tasks={props.tasks}
          roster={roster}
          canEdit={canEdit}
        />
      ) : null}
      {active === 'issues' ? (
        <IssuesBlockersTab workstreamId={w.id} issues={props.issues} roster={roster} canEdit={canEdit} />
      ) : null}
      {active === 'weekly_routine' ? (
        <WeeklyRoutineTab
          workstreamId={w.id}
          template={props.template}
          runs12w={props.runs}
          currentWeekKey={props.currentWeekKey}
          canEdit={canEdit}
        />
      ) : null}
      {active === 'cycle_matrix' ? (
        <CycleMatrixTab workstreamId={w.id} cycles={props.cycles} entities={props.entities} canEdit={canEdit} />
      ) : null}
      </div>
    </div>
  );
}
