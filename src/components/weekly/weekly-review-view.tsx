'use client';

import { FileDown, Presentation } from 'lucide-react';
import Link from 'next/link';
import { CommentsThread } from '@/components/comments/comments-thread';
import { DeliverableCards, type GalleryItem } from '@/components/deliverables/deliverables-gallery';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { EmptyState } from '@/components/ui/empty-state';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { setDeliverableFeaturedAction } from '@/lib/actions/deliverables';
import { updatePublishedNotesAction } from '@/lib/actions/snapshots';
import { useAction } from '@/lib/client/use-action';
import { computeCycleSummary } from '@/lib/domain/cycle-summary';
import { MICROCOPY, NAV_LABELS } from '@/lib/domain/glossary';
import { formatThaiWeekRange, weekRangeOf } from '@/lib/domain/iso-week';
import { projectMeetingSafeView, resolveFeaturedDeliverables } from '@/lib/domain/snapshot-projection';
import { buildWeeklyDiff } from '@/lib/domain/weekly-diff';
import type {
  ActionItemRow, CommentRow, ProfileRow, SnapshotInternalNotesRow, SnapshotPayloadV1,
  TeamRosterMember, WeeklySnapshotRow,
} from '@/types/database';
import { CycleReadinessTable, RoutineLog } from './cadence-detail';
import { FollowupBanner } from './followup-banner';
import { MeetingModeBar } from './meeting-mode-bar';
import { PrepareDraftButton, SnapshotControls } from './snapshot-draft-controls';
import { WeekSelector, type WeekOption } from './week-selector';
import { WeeklyDiffColumns } from './weekly-diff-columns';
import { WorkstreamHealthGrid } from './workstream-health-grid';

export interface WeeklyReviewProps {
  mode: 'live' | 'snapshot';
  snapshot?: WeeklySnapshotRow | null;
  internalNotes?: SnapshotInternalNotesRow | null;
  liveData?: SnapshotPayloadV1 | null;
  profile: Pick<ProfileRow, 'id' | 'role' | 'full_name'>;
  roster: TeamRosterMember[];
  actionItems: ActionItemRow[];
  comments: CommentRow[];
  signedUrls: Record<string, string | null>;
  weeks?: WeekOption[];
  draftWeeks?: string[];
  weekKeys?: Record<string, string>;
}

/** Meeting Mode filters records before render and recomputes cycle totals from what is left. */
function safePayload(payload: SnapshotPayloadV1, meetingMode: boolean): SnapshotPayloadV1 {
  if (!meetingMode) return payload;
  const safe = projectMeetingSafeView(payload, { meetingMode });
  return {
    ...safe,
    workstreams: safe.workstreams.map((w) => ({
      ...w,
      cycles: w.cycles.map((c) => ({ ...c, summary: c.stages.length ? computeCycleSummary(c.stages, c.entities) : c.summary })),
    })),
  };
}

export function WeeklyReviewView({
  mode, snapshot, internalNotes, liveData, profile, roster, actionItems, comments, signedUrls,
  weeks, draftWeeks = [], weekKeys = {},
}: WeeklyReviewProps) {
  const { meetingMode, setMeetingMode, viewMode, setViewMode, maskAliases, toggleMaskAliases } = useMeetingMode();
  const { run, error } = useAction();
  const raw = mode === 'snapshot' ? snapshot?.leadership_payload : liveData;
  if (!raw) return <EmptyState title="ไม่พบข้อมูลสัปดาห์นี้" />;

  const payload = safePayload(raw, meetingMode);
  const weekKey = snapshot?.week_key ?? payload.week_key;
  const range = payload.week_start ? { weekStart: payload.week_start, weekEnd: payload.week_end } : weekRangeOf(weekKey);
  const weekLabel = `${weekKey} (${formatThaiWeekRange(range.weekStart, range.weekEnd)})`;
  const team = profile.role !== 'viewer';
  const canEdit = team && !meetingMode;
  const executive = viewMode === 'executive';
  const diff = buildWeeklyDiff(payload);
  const names = payload.workstreams.map((w) => ({ id: w.id, name: w.name }));
  const featuredIds = snapshot?.featured_deliverable_ids ?? [];
  const items: GalleryItem[] = payload.deliverables.map((d) => ({
    ...d,
    is_featured: mode === 'snapshot' ? featuredIds.includes(d.id) : d.is_featured,
  }));
  const featured: GalleryItem[] =
    mode === 'snapshot' && snapshot
      ? resolveFeaturedDeliverables({ featured_deliverable_ids: featuredIds, leadership_payload: payload }).map((d) => ({ ...d, is_featured: true }))
      : items.filter((d) => d.is_featured);
  const gallery = executive ? featured.slice(0, 4) : items;
  const toggleFeatured = (d: GalleryItem) =>
    run(() =>
      mode === 'snapshot' && snapshot
        ? updatePublishedNotesAction({ snapshot_id: snapshot.id, featured_deliverable_ids: d.is_featured ? featuredIds.filter((id) => id !== d.id) : [...featuredIds, d.id] })
        : setDeliverableFeaturedAction(d.id, !d.is_featured),
    );

  const cadence = payload.workstreams.filter((w) => w.routine_runs.length || w.cycles.length);
  const internalRows =
    canEdit && internalNotes?.internal_payload
      ? internalNotes.internal_payload.workstreams.flatMap((w) =>
          [...w.completed_tasks, ...w.active_tasks, ...w.open_issues, ...w.resolved_issues].map((t) => ({ id: t.id, title: t.title, workstream: w.name })))
      : [];
  const printHref = `/weekly/${mode === 'live' ? 'live' : weekKey}/print?view=${viewMode}&maskAliases=${maskAliases}`;

  return (
    <div className={meetingMode ? 'space-y-8' : 'space-y-6'}>
      <MeetingModeBar weekLabel={weekLabel} isDraft={snapshot?.status === 'draft'} />
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="page-title">{NAV_LABELS.weekly.title}</h1>
          {!meetingMode && weeks ? <WeekSelector weeks={weeks} activeWeekKey={mode === 'live' ? null : weekKey} /> : null}
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <div role="group" aria-label="มุมมอง" className="inline-flex gap-1 rounded-[8px] bg-inset p-1">
            {(['executive', 'operational'] as const).map((v) => (
              <button key={v} type="button" className={`btn btn-sm ${viewMode === v ? 'btn-primary' : ''}`} aria-pressed={viewMode === v} onClick={() => setViewMode(v)}>
                {v === 'executive' ? MICROCOPY.executiveView : MICROCOPY.operationalView}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm" aria-pressed={maskAliases} onClick={toggleMaskAliases}>{maskAliases ? MICROCOPY.maskOn : MICROCOPY.maskOff}</button>
          {meetingMode ? null : (
            <button type="button" className="btn btn-sm" onClick={() => setMeetingMode(true)}><Presentation size={15} strokeWidth={1.5} aria-hidden />{MICROCOPY.meetingMode}</button>
          )}
          <Link className="btn btn-sm" href={printHref}><FileDown size={15} strokeWidth={1.5} aria-hidden />{MICROCOPY.exportPdf}</Link>
          {canEdit && mode === 'live' ? <PrepareDraftButton weeks={draftWeeks} /> : null}
        </div>
        {canEdit && snapshot ? <SnapshotControls snapshot={snapshot} internalNotes={internalNotes ?? null} /> : null}
        <ActionError message={error} />
      </header>

      <section data-meeting-section className="space-y-3">
        <FollowupBanner items={actionItems} workstreams={names} weekKeys={weekKeys} canEdit={team} />
        <div className="card border-l-[3px] !border-l-accent px-5 py-4">
          <p className="eyebrow mb-1 flex flex-wrap items-center gap-2">
            Weekly Headline · {weekKey}
            {snapshot ? <StatusPill domain="snapshot" value={snapshot.status} /> : <span className="normal-case">ยังไม่ปิดรอบ</span>}
          </p>
          <p className={`max-w-[75ch] font-medium leading-[1.65] ${meetingMode ? 'text-[23px]' : 'text-[18px]'}`}>
            {snapshot?.headline || (mode === 'live' ? `ความคืบหน้าปัจจุบัน ${weekLabel}` : 'ยังไม่ได้ใส่ Headline')}
          </p>
        </div>
        {canEdit && !executive && internalNotes ? (
          <details className="card internal-row px-4 py-3">
            <summary className="flex cursor-pointer items-center gap-2 text-[13px] font-medium">โน้ตภายในทีมของ Snapshot <InternalBadge /></summary>
            <p className="mt-2 whitespace-pre-wrap leading-[1.65]">{internalNotes.notes || 'ยังไม่มีโน้ต'}</p>
            {internalRows.length ? (
              <ul className="mt-2 text-[13px] leading-[1.6]">
                {internalRows.map((r) => <li key={r.id}>{r.title} <span className="caption">· {r.workstream}</span></li>)}
              </ul>
            ) : null}
          </details>
        ) : null}
      </section>

      <section data-meeting-section className="space-y-2">
        <h2 className="section-title">ภาพรวมทุกโปรเจกต์ ({payload.workstreams.length})</h2>
        <WorkstreamHealthGrid workstreams={payload.workstreams} viewMode={viewMode} />
      </section>

      <section data-meeting-section className="space-y-2">
        <h2 className="section-title">{executive ? 'ภาพความคืบหน้าแนะนำ' : 'ภาพชิ้นงานประจำสัปดาห์'} ({gallery.length})</h2>
        {gallery.length ? (
          <DeliverableCards
            items={gallery}
            signedUrls={signedUrls}
            source={mode === 'snapshot' ? 'snapshot' : 'deliverable'}
            sourceId={mode === 'snapshot' ? snapshot?.id : undefined}
            onToggleFeatured={canEdit && !executive ? toggleFeatured : undefined}
          />
        ) : <p className="caption">ยังไม่มีภาพชิ้นงาน</p>}
      </section>

      <section data-meeting-section className="space-y-2">
        <h2 className="section-title">ความเคลื่อนไหวประจำสัปดาห์</h2>
        <WeeklyDiffColumns {...diff} viewMode={viewMode} />
      </section>

      <section data-meeting-section className="space-y-4">
        {!executive && cadence.length ? (
          <details className="card" open={meetingMode || undefined}>
            <summary className="card-head cursor-pointer section-title">Operational Cadence (Routine และ Cycle)</summary>
            <div className="card-body space-y-5">
              {cadence.map((w) => (
                <div key={w.id} className="space-y-3">
                  <h3 className="section-title">{w.name}</h3>
                  <RoutineLog workstream={w} />
                  {w.cycles.map((c) => <CycleReadinessTable key={c.cycle_id} cycle={c} maskAliases={maskAliases} />)}
                </div>
              ))}
            </div>
          </details>
        ) : null}
        {mode === 'snapshot' && snapshot ? (
          <div className="card">
            <header className="card-head"><h2 className="section-title">ความเห็นและข้อสรุปจากการประชุม</h2></header>
            <div className="card-body">
              <CommentsThread targetType="snapshot" targetId={snapshot.id} snapshotId={snapshot.id} comments={comments} currentProfile={profile} roster={roster} />
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
