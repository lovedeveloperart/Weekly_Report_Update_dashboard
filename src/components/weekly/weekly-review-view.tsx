'use client';

import { ChevronDown, Eye, EyeOff, FileDown, Lock, Presentation } from 'lucide-react';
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
  ActionItemRow,
  CommentRow,
  ProfileRow,
  SnapshotInternalNotesRow,
  SnapshotPayloadV1,
  TeamRosterMember,
  WeeklySnapshotRow,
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
  /** Weekly meeting day as an ISO weekday: 1=Mon..7=Sun. */
  meetingDay?: number;
}

/** Meeting Mode filters records before render and recomputes cycle totals from what is left. */
function safePayload(payload: SnapshotPayloadV1, meetingMode: boolean): SnapshotPayloadV1 {
  if (!meetingMode) return payload;
  const safe = projectMeetingSafeView(payload, { meetingMode });
  return {
    ...safe,
    workstreams: safe.workstreams.map((w) => ({
      ...w,
      cycles: w.cycles.map((c) => ({
        ...c,
        summary: c.stages.length ? computeCycleSummary(c.stages, c.entities) : c.summary,
      })),
    })),
  };
}

export function WeeklyReviewView({
  mode,
  snapshot,
  internalNotes,
  liveData,
  profile,
  roster,
  actionItems,
  comments,
  signedUrls,
  weeks,
  draftWeeks = [],
  weekKeys = {},
}: WeeklyReviewProps) {
  const { meetingMode, setMeetingMode, viewMode, setViewMode, maskAliases, toggleMaskAliases } = useMeetingMode();
  const { run, error } = useAction();
  const raw = mode === 'snapshot' ? snapshot?.leadership_payload : liveData;
  if (!raw) return <EmptyState title="ไม่พบข้อมูลสัปดาห์นี้" hint="ลองเลือกสัปดาห์อื่นจากแถบด้านบน หรือเตรียม Draft ใหม่" />;

  const payload = safePayload(raw, meetingMode);
  const weekKey = snapshot?.week_key ?? payload.week_key;
  const range = payload.week_start ? { weekStart: payload.week_start, weekEnd: payload.week_end } : weekRangeOf(weekKey);
  const dateRange = formatThaiWeekRange(range.weekStart, range.weekEnd);
  const weekLabel = `${weekKey} (${dateRange})`;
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
      ? resolveFeaturedDeliverables({ featured_deliverable_ids: featuredIds, leadership_payload: payload }).map((d) => ({
          ...d,
          is_featured: true,
        }))
      : items.filter((d) => d.is_featured);
  const gallery = executive ? featured.slice(0, 4) : items;

  const toggleFeatured = (d: GalleryItem) =>
    run(() =>
      mode === 'snapshot' && snapshot
        ? updatePublishedNotesAction({
            snapshot_id: snapshot.id,
            featured_deliverable_ids: d.is_featured
              ? featuredIds.filter((id) => id !== d.id)
              : [...featuredIds, d.id],
          })
        : setDeliverableFeaturedAction(d.id, !d.is_featured),
    );

  const healthCounts = payload.workstreams.reduce(
    (acc, w) => {
      acc[w.health] += 1;
      return acc;
    },
    { on_track: 0, at_risk: 0, blocked: 0 },
  );

  const cadence = payload.workstreams.filter((w) => w.routine_runs.length || w.cycles.length);
  const internalRows =
    canEdit && internalNotes?.internal_payload
      ? internalNotes.internal_payload.workstreams.flatMap((w) =>
          [...w.completed_tasks, ...w.active_tasks, ...w.open_issues, ...w.resolved_issues].map((t) => ({
            id: t.id,
            title: t.title,
            workstream: w.name,
          })),
        )
      : [];
  const printHref = `/weekly/${mode === 'live' ? 'live' : weekKey}/print?view=${viewMode}&maskAliases=${maskAliases}`;

  return (
    <div className={meetingMode ? 'space-y-9' : 'space-y-7'}>
      <MeetingModeBar weekLabel={weekLabel} isDraft={snapshot?.status === 'draft'} />

      {/* Workspace Header & Action Toolbar */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="page-title">{NAV_LABELS.weekly.title}</h1>
            <p className="caption mt-1.5 flex flex-wrap items-center gap-2 font-sans tabular-nums">
              <span className="font-mono font-medium text-ink-secondary">{weekKey}</span>
              <span aria-hidden>·</span>
              <span>{dateRange}</span>
              {snapshot ? (
                <StatusPill domain="snapshot" value={snapshot.status} />
              ) : (
                <span className="rounded-full border border-border-default bg-subtle px-2.5 py-[2px] text-[11.5px] font-medium text-ink-secondary">
                  Live · ยังไม่ปิดรอบ
                </span>
              )}
            </p>
          </div>
          {!meetingMode && weeks ? (
            <WeekSelector weeks={weeks} activeWeekKey={mode === 'live' ? null : weekKey} />
          ) : null}
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-border-default bg-surface px-4 py-2.5">
          <div role="group" aria-label="มุมมอง" className="segmented">
            {(['executive', 'operational'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className="segmented-item"
                aria-pressed={viewMode === v}
                onClick={() => setViewMode(v)}
              >
                {v === 'executive' ? MICROCOPY.executiveView : MICROCOPY.operationalView}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`btn btn-sm btn-pill ${maskAliases ? 'border-accent-border bg-accent-tint text-accent' : ''}`}
              aria-pressed={maskAliases}
              onClick={toggleMaskAliases}
            >
              {maskAliases ? <EyeOff size={14} strokeWidth={1.65} aria-hidden /> : <Eye size={14} strokeWidth={1.65} aria-hidden />}
              {maskAliases ? MICROCOPY.maskOn : MICROCOPY.maskOff}
            </button>
            {meetingMode ? null : (
              <button type="button" className="btn btn-sm btn-pill" onClick={() => setMeetingMode(true)}>
                <Presentation size={14} strokeWidth={1.65} aria-hidden />
                {MICROCOPY.meetingMode}
              </button>
            )}
            <Link className="btn btn-sm btn-pill" href={printHref}>
              <FileDown size={14} strokeWidth={1.65} aria-hidden />
              {MICROCOPY.exportPdf}
            </Link>
            {canEdit && mode === 'live' ? <PrepareDraftButton weeks={draftWeeks} /> : null}
          </div>
        </div>

        {canEdit && snapshot ? <SnapshotControls snapshot={snapshot} internalNotes={internalNotes ?? null} /> : null}
        <ActionError message={error} />
      </header>

      {/* Weekly Headline & Follow-ups */}
      <section data-meeting-section className="space-y-4">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-subtle/55 px-6 py-3">
            <h2 className="text-[13px] font-semibold leading-[1.4] text-ink-secondary">
              สาระสำคัญประจำสัปดาห์ · <span className="font-mono font-medium">{weekKey}</span>
            </h2>
            {snapshot ? <StatusPill domain="snapshot" value={snapshot.status} /> : null}
          </div>
          <div className="px-6 py-5 sm:px-7 sm:py-6">
            <p className={`max-w-[70ch] font-medium leading-[1.62] text-ink-primary ${meetingMode ? 'text-[23px]' : 'text-[18.5px]'}`}>
              {snapshot?.headline || (mode === 'live' ? `ความคืบหน้าปัจจุบัน ${weekLabel}` : 'ยังไม่ได้ใส่ Headline')}
            </p>
          </div>
        </div>

        <FollowupBanner items={actionItems} workstreams={names} weekKeys={weekKeys} canEdit={team} />

        {canEdit && !executive && internalNotes ? (
          <details className="card internal-card overflow-hidden">
            <summary className="card-head cursor-pointer border-internal-border/80">
              <span className="flex items-center gap-2 text-[13.5px] font-semibold text-internal-ink">
                <Lock size={14} strokeWidth={1.7} aria-hidden />
                โน้ตภายในทีมของ Snapshot
                <InternalBadge />
              </span>
              <ChevronDown size={16} strokeWidth={1.6} aria-hidden className="disclosure-chevron text-internal-ink" />
            </summary>
            <div className="space-y-3 px-6 py-4 text-[13.5px] leading-[1.65] text-ink-primary">
              <p className="max-w-[72ch] whitespace-pre-wrap">{internalNotes.notes || 'ยังไม่มีโน้ต'}</p>
              {internalRows.length ? (
                <ul className="divide-y divide-internal-border/60 rounded-[14px] border border-internal-border/70 bg-surface/80 px-4 text-[13px] leading-[1.55]">
                  {internalRows.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                      <span className="min-w-0 break-words">{r.title}</span>
                      <span className="caption shrink-0">{r.workstream}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </details>
        ) : null}
      </section>

      {/* Portfolio Health Overview */}
      <section key={`health-${viewMode}`} data-meeting-section className="motion-panel space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title text-[16px]">ภาพรวมทุกโปรเจกต์</h2>
          <p className="caption flex flex-wrap items-center gap-3 tabular-nums">
            <span>ทั้งหมด {payload.workstreams.length}</span>
            {healthCounts.on_track > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-ok-ink">
                <span aria-hidden className="size-1.5 rounded-full bg-ok-dot" />ปกติ {healthCounts.on_track}
              </span>
            ) : null}
            {healthCounts.at_risk > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-warn-ink">
                <span aria-hidden className="size-1.5 rounded-full bg-warn-dot" />เฝ้าระวัง {healthCounts.at_risk}
              </span>
            ) : null}
            {healthCounts.blocked > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-crit-ink">
                <span aria-hidden className="size-1.5 rounded-full bg-crit-dot" />ติดขัด {healthCounts.blocked}
              </span>
            ) : null}
          </p>
        </div>
        <WorkstreamHealthGrid workstreams={payload.workstreams} viewMode={viewMode} />
      </section>

      {/* Weekly Diff Columns */}
      <section key={`diff-${viewMode}`} data-meeting-section className="motion-panel space-y-3">
        <h2 className="section-title text-[16px]">ความเคลื่อนไหวประจำสัปดาห์</h2>
        <WeeklyDiffColumns {...diff} viewMode={viewMode} />
      </section>

      {/* Visual Deliverables */}
      <section data-meeting-section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title text-[16px]">{executive ? 'ภาพความคืบหน้าแนะนำ' : 'ภาพชิ้นงานประจำสัปดาห์'}</h2>
          <span className="caption tabular-nums">{gallery.length} รายการ</span>
        </div>
        {gallery.length ? (
          <DeliverableCards
            items={gallery}
            signedUrls={signedUrls}
            source={mode === 'snapshot' ? 'snapshot' : 'deliverable'}
            sourceId={mode === 'snapshot' ? snapshot?.id : undefined}
            onToggleFeatured={canEdit && !executive ? toggleFeatured : undefined}
          />
        ) : (
          <EmptyState title="ยังไม่มีภาพชิ้นงานในสัปดาห์นี้" />
        )}
      </section>

      {/* Operational Cadence & Meeting Comments */}
      <section data-meeting-section className="space-y-4">
        {!executive && cadence.length ? (
          <details className="card overflow-hidden" open={meetingMode || undefined}>
            <summary className="card-head cursor-pointer hover:bg-row-hover">
              <h2 className="section-title">Operational Cadence (Routine และ Cycle)</h2>
              <ChevronDown size={16} strokeWidth={1.6} aria-hidden className="disclosure-chevron text-ink-tertiary" />
            </summary>
            <div className="card-body divide-y divide-border-subtle space-y-6">
              {cadence.map((w) => (
                <div key={w.id} className="space-y-4 pt-6 first:pt-0">
                  <h3 className="text-[14.5px] font-semibold text-ink-primary">{w.name}</h3>
                  <RoutineLog workstream={w} />
                  {w.cycles.map((c) => (
                    <CycleReadinessTable key={c.cycle_id} cycle={c} maskAliases={maskAliases} />
                  ))}
                </div>
              ))}
            </div>
          </details>
        ) : null}

        {mode === 'snapshot' && snapshot ? (
          <section className="card overflow-hidden">
            <header className="card-head">
              <h2 className="section-title">ความเห็นและข้อสรุปจากการประชุม</h2>
              <span className="caption tabular-nums">{meetingMode ? comments.filter((c) => c.visibility !== 'team_internal').length : comments.length} ความเห็น</span>
            </header>
            <div className="card-body">
              <CommentsThread
                targetType="snapshot"
                targetId={snapshot.id}
                snapshotId={snapshot.id}
                comments={comments}
                currentProfile={profile}
                roster={roster}
              />
            </div>
          </section>
        ) : null}
      </section>
    </div>
  );
}
