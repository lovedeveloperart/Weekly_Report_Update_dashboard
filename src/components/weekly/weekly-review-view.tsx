'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Eye, EyeOff, FileDown, Link2, Lock, Presentation } from 'lucide-react';
import type { SnapshotCycleEntity, TeamRosterMember, ViewMode } from '@/types/database';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { formatDateTime } from '@/lib/domain/datetime';
import { MICROCOPY, STATUS_LABELS, viewerLatestPublishedNotice, viewerLiveNotice } from '@/lib/domain/glossary';
import { formatWeekLabel } from '@/lib/domain/iso-week';
import { projectMeetingSafeView } from '@/lib/domain/snapshot-projection';
import { buildDiffFromPayload, type ViewPayload } from '@/lib/domain/weekly-view';
import { CommentsThread, type ThreadProfile } from '@/components/comments/comments-thread';
import { BeforeAfterSlider } from '@/components/deliverables/before-after-slider';
import { SignedDeliverableImage } from '@/components/deliverables/signed-deliverable-image';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { RoutineConsistencyStrip } from '@/components/routines/routine-consistency-strip';
import { Button } from '@/components/ui/button';
import { EditorialCard } from '@/components/ui/editorial-card';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';
import { FollowupBanner, type BannerItem } from './followup-banner';
import { MeetingModeBar } from './meeting-mode-bar';
import { MeetingModeDock } from './meeting-mode-dock';
import { SnapshotDraftControls, type ControlsSnapshot } from './snapshot-draft-controls';
import { WeekSelector, type WeekOption } from './week-selector';
import { WeeklyDiffColumns } from './weekly-diff-columns';
import { WorkstreamHealthGrid } from './workstream-health-grid';

type Deliv = ViewPayload['deliverables'][number];

/** Presentation anchors stepped through with ←/→ in Meeting Mode (§5.2). */
const SECTIONS = ['Follow-up & Weekly Headline', 'Workstreams Overview', 'Visual Deliverables', 'Weekly Diff & Blockers', 'Cadence & Comments'];

export interface WeeklyReviewProps {
  mode: 'live' | 'draft' | 'published';
  weekKey: string;
  liveWeekKey: string;
  payload: ViewPayload;
  snapshot: ControlsSnapshot | null;
  actionItems: BannerItem[];
  comments: Parameters<typeof CommentsThread>[0]['comments'];
  roster: TeamRosterMember[];
  profile: ThreadProfile;
  signedUrls: Record<string, string | null>;
  weeks: WeekOption[];
  selectableDraftWeeks: string[];
  /** Viewer context strip (Option A landing). */
  viewerContext: { kind: 'latest'; weekKey: string; publishedAt: string | null } | { kind: 'live'; latestWeekKey: string | null } | { kind: 'cold-start' } | null;
}

/**
 * Weekly Review (§5.1) for Live, Draft and Published weeks. Everything is filtered through the
 * Meeting Mode veil first, so team_internal items and internal notes are never rendered while presenting.
 */
export function WeeklyReviewView(props: WeeklyReviewProps) {
  const { mode, weekKey, snapshot, profile, roster, signedUrls } = props;
  const { meetingMode, setMeetingMode, maskAliases, toggleMaskAliases, viewMode, setViewMode } = useMeetingMode();
  const canEdit = profile.role === 'admin' || profile.role === 'editor';
  const [lightbox, setLightbox] = useState<Deliv | null>(null);
  const [section, setSection] = useState(0);
  const sectionCount = SECTIONS.length;
  const goTo = useCallback((i: number) => {
    const next = Math.max(0, Math.min(SECTIONS.length - 1, i));
    document.querySelector(`[data-present-section="${next}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setSection(next);
  }, []);
  useEffect(() => {
    if (!meetingMode) setSection(0);
  }, [meetingMode]);
  const sectionClass = (i: number) =>
    cx('flex flex-col gap-6 scroll-mt-24 [.meeting-mode_&]:gap-8', meetingMode && section === i && 'border-l-2 border-l-accent pl-4 -ml-[18px]');

  const payload = useMemo(() => projectMeetingSafeView(props.payload, { meetingMode }), [props.payload, meetingMode]);
  const diff = useMemo(() => buildDiffFromPayload(payload, viewMode), [payload, viewMode]);
  const showInternalNotes = canEdit && !meetingMode && mode !== 'live' && snapshot?.internal_notes;

  const featured = useMemo(() => {
    if (mode === 'live') return payload.deliverables.filter((d) => d.is_featured);
    const byId = new Map(payload.deliverables.map((d) => [d.id, d]));
    return (snapshot?.featured_deliverable_ids ?? []).flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []));
  }, [mode, payload.deliverables, snapshot]);
  const deliverables = viewMode === 'executive' ? featured.slice(0, 4) : payload.deliverables;
  const imageSource = mode === 'live' ? 'deliverable' : 'snapshot';
  const imageId = (d: Deliv) => (mode === 'live' ? d.id : snapshot!.id);

  const allActive = payload.workstreams.reduce((n, w) => n + w.active_tasks.length, 0);
  const allIssues = payload.workstreams.reduce((n, w) => n + w.open_issues.length, 0);
  const allDone = payload.workstreams.reduce((n, w) => n + w.completed_tasks.length, 0);

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border-default bg-surface">
        <div className="mx-auto flex max-w-[var(--content-max)] flex-wrap items-center gap-x-4 gap-y-2 px-6 py-2.5 lg:px-8 [.meeting-mode_&]:max-w-[var(--content-max-meeting)]">
          <h1 className="text-[18px] font-semibold leading-[1.35] text-ink-primary">Weekly Review</h1>
          {meetingMode ? (
            <MeetingModeBar weekLabel={formatWeekLabel(weekKey)} isDraft={mode === 'draft'} sectionIndex={section} sectionCount={sectionCount} sectionLabel={SECTIONS[section]} />
          ) : (
            <WeekSelector weeks={props.weeks} selected={mode === 'live' ? 'live' : weekKey} liveWeekKey={props.liveWeekKey} />
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Segmented<ViewMode>
              label="มุมมอง"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'executive', label: STATUS_LABELS.view.executive },
                { value: 'operational', label: STATUS_LABELS.view.operational },
              ]}
            />
            <Button size="sm" variant={maskAliases ? 'primary' : 'secondary'} aria-pressed={maskAliases} onClick={toggleMaskAliases} title={maskAliases ? MICROCOPY.maskAliasesOnHelp : MICROCOPY.maskAliasesOffHelp}>
              {maskAliases ? <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={15} strokeWidth={1.5} aria-hidden="true" />}
              {maskAliases ? MICROCOPY.maskAliasesOn : MICROCOPY.maskAliasesOff}
            </Button>
            <Button size="sm" variant={meetingMode ? 'primary' : 'secondary'} aria-pressed={meetingMode} onClick={() => setMeetingMode(!meetingMode)} title={MICROCOPY.meetingModeHelp}>
              <Presentation size={15} strokeWidth={1.5} aria-hidden="true" />
              {meetingMode ? MICROCOPY.meetingModeOff : MICROCOPY.meetingModeOn}
            </Button>
            {mode !== 'draft' || canEdit ? (
              <Link
                href={`/weekly/${mode === 'live' ? 'live' : weekKey}/print?view=${viewMode}&maskAliases=${maskAliases}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border-default px-2.5 text-[13px] font-medium text-ink-primary hover:bg-row-hover"
                title={MICROCOPY.exportPdfHelp}
              >
                <FileDown size={15} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.exportPdf}
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      {props.viewerContext && !meetingMode ? <ViewerStrip ctx={props.viewerContext} liveWeekKey={props.liveWeekKey} /> : null}

      <div className="mx-auto flex max-w-[var(--content-max)] flex-col gap-6 px-6 py-6 lg:px-8 [.meeting-mode_&]:max-w-[var(--content-max-meeting)] [.meeting-mode_&]:gap-8">
        {canEdit ? (
          <SnapshotDraftControls
            mode={mode}
            snapshot={snapshot}
            selectableWeeks={props.selectableDraftWeeks}
            featuredChoices={props.payload.deliverables
              .filter((d) => d.visibility === 'leadership_visible')
              .map((d) => ({ id: d.id, title: d.title, workstream_name: d.workstream_name }))}
            counts={{ done: allDone, carry: allActive, issues: allIssues }}
          />
        ) : null}

        {meetingMode && mode === 'draft' ? (
          <p className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-2 text-[13px] text-warn-ink">{MICROCOPY.meetingModeDraftBanner}</p>
        ) : null}

        <div data-present-section="0" className={sectionClass(0)}>
        <FollowupBanner items={props.actionItems} canEdit={canEdit} viewMode={viewMode} />

        <section data-present-anchor="headline" className="rounded-[8px] border border-border-default border-l-[3px] border-l-accent bg-surface px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow-en">
              Weekly headline · <span className="font-mono normal-case tracking-normal">{weekKey}</span>
            </p>
            {mode === 'live' ? (
              <span className="text-[12px] text-ink-tertiary">Live · ยังไม่ปิดรอบสรุป</span>
            ) : (
              <StatusPill domain="snapshot" value={mode} />
            )}
          </div>
          <p className="mt-1.5 max-w-[68ch] text-[18px] font-medium leading-[1.5] text-ink-primary [.meeting-mode_&]:text-[23px]">
            {mode === 'live' ? 'ข้อมูลความคืบหน้าปัจจุบันของสัปดาห์นี้ — Headline จะเขียนตอนเตรียมสรุปรอบสัปดาห์' : snapshot?.headline || '—'}
          </p>
          {showInternalNotes && viewMode === 'operational' ? (
            <details className="mt-3 rounded-[6px] border border-dashed border-internal-border bg-internal-bg px-3 py-2">
              <summary className="flex cursor-pointer items-center gap-1.5 text-[12.5px] font-medium text-internal-ink">
                <Lock size={12} strokeWidth={1.5} aria-hidden="true" /> Snapshot internal notes
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-[1.65] text-ink-secondary">{snapshot!.internal_notes}</p>
            </details>
          ) : null}
        </section>

        </div>

        <section data-present-anchor="workstreams" data-present-section="1" className={cx('flex flex-col gap-3 scroll-mt-24', meetingMode && section === 1 && 'border-l-2 border-l-accent pl-4 -ml-[18px]')}>
          <p className="eyebrow-en">Workstreams overview ({payload.workstreams.length})</p>
          <WorkstreamHealthGrid workstreams={payload.workstreams} viewMode={viewMode} />
        </section>

        <section data-present-anchor="deliverables" data-present-section="2" className={cx('flex flex-col gap-3 scroll-mt-24', meetingMode && section === 2 && 'border-l-2 border-l-accent pl-4 -ml-[18px]')}>
          <div className="flex items-center justify-between">
            <p className="eyebrow-en">
              {viewMode === 'executive' ? 'Featured deliverables' : 'Visual deliverables'} ({deliverables.length})
            </p>
            {!meetingMode ? (
              <Link href="/deliverables" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                เปิดแกลเลอรี <ArrowUpRight size={13} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
          {deliverables.length === 0 ? (
            <EmptyState title={viewMode === 'executive' ? 'ยังไม่มีภาพแนะนำในรอบนี้' : MICROCOPY.noDeliverables} />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {deliverables.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => (d.deliverable_type === 'link' ? window.open(d.external_url!, '_blank', 'noopener') : setLightbox(d))}
                    className={cx(
                      'group flex w-full flex-col overflow-hidden rounded-[8px] border bg-surface text-left hover:border-border-strong',
                      d.visibility === 'team_internal' ? 'border-dashed border-internal-border' : 'border-border-default',
                    )}
                  >
                    {d.deliverable_type === 'link' || !d.image_path ? (
                      <span className="grid aspect-[16/10] place-items-center border-b border-border-subtle bg-subtle">
                        <Link2 size={20} strokeWidth={1.5} aria-hidden="true" className="text-ink-muted" />
                      </span>
                    ) : (
                      <SignedDeliverableImage
                        source={imageSource}
                        sourceId={imageId(d)}
                        path={d.image_path}
                        initialSignedUrl={signedUrls[d.image_path] ?? null}
                        alt={d.title}
                        meetingMode={meetingMode}
                        className="aspect-[16/10] w-full border-b border-border-subtle object-cover object-top"
                      />
                    )}
                    <span className="flex flex-col px-3.5 py-2.5">
                      <span className="truncate py-[2px] text-[13.5px] font-medium leading-[1.45] text-ink-primary group-hover:underline">{d.title}</span>
                      <span className="text-[12px] text-ink-tertiary">
                        {d.workstream_name} · <span className="font-mono tabular-nums">{d.week_key.slice(5)}</span>
                        {d.visibility === 'team_internal' ? ' · Internal' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section data-present-anchor="diff" data-present-section="3" className={cx('flex flex-col gap-3 scroll-mt-24', meetingMode && section === 3 && 'border-l-2 border-l-accent pl-4 -ml-[18px]')}>
          <p className="eyebrow-en">Weekly diff · เสร็จแล้ว / ค้างต่อ / ติดขัด</p>
          <WeeklyDiffColumns {...diff} viewMode={viewMode} />
        </section>

        <div data-present-section="4" className={sectionClass(4)}>
        {viewMode === 'operational' ? <CadenceAccordion payload={payload} maskAliases={maskAliases} /> : null}

        {snapshot && mode !== 'live' ? (
          <section data-present-anchor="comments">
            <EditorialCard eyebrow="Comments" title="ความเห็นและการตัดสินใจในที่ประชุม">
              <CommentsThread targetType="snapshot" targetId={snapshot.id} snapshotId={snapshot.id} comments={props.comments} roster={roster} currentProfile={profile} />
            </EditorialCard>
          </section>
        ) : null}
        </div>
      </div>

      {meetingMode ? <MeetingModeDock sectionIndex={section} sectionCount={sectionCount} onPrev={() => goTo(section - 1)} onNext={() => goTo(section + 1)} /> : null}

      {lightbox ? (
        <Modal title={`${lightbox.workstream_name} · ${lightbox.week_key} · ${lightbox.title}`} onClose={() => setLightbox(null)} width="max-w-[1160px]">
          {lightbox.deliverable_type === 'before_after' && lightbox.before_image_path && lightbox.image_path ? (
            <BeforeAfterSlider
              title={lightbox.title}
              caption={lightbox.caption}
              externalUrl={lightbox.external_url}
              onClose={() => setLightbox(null)}
              before={<SignedDeliverableImage source={imageSource} sourceId={imageId(lightbox)} path={lightbox.before_image_path} initialSignedUrl={signedUrls[lightbox.before_image_path] ?? null} alt={`${lightbox.title} (Before)`} meetingMode={meetingMode} />}
              after={<SignedDeliverableImage source={imageSource} sourceId={imageId(lightbox)} path={lightbox.image_path} initialSignedUrl={signedUrls[lightbox.image_path] ?? null} alt={`${lightbox.title} (After)`} meetingMode={meetingMode} />}
            />
          ) : lightbox.image_path ? (
            <div className="flex flex-col gap-3">
              <SignedDeliverableImage source={imageSource} sourceId={imageId(lightbox)} path={lightbox.image_path} initialSignedUrl={signedUrls[lightbox.image_path] ?? null} alt={lightbox.title} meetingMode={meetingMode} className="w-full rounded-[8px] border border-border-default" />
              {lightbox.caption ? <p className="max-w-[68ch] text-[13.5px] leading-[1.65] text-ink-secondary">{lightbox.caption}</p> : null}
            </div>
          ) : null}
        </Modal>
      ) : null}
    </>
  );
}

function ViewerStrip({ ctx, liveWeekKey }: { ctx: NonNullable<WeeklyReviewProps['viewerContext']>; liveWeekKey: string }) {
  const base = 'border-b px-6 py-2 text-[13px] leading-[1.5] lg:px-8';
  if (ctx.kind === 'latest') {
    return (
      <div className={cx(base, 'border-accent-border bg-accent-tint text-accent')}>
        <div className="mx-auto flex max-w-[var(--content-max)] flex-wrap items-center justify-between gap-2">
          <span>{viewerLatestPublishedNotice(ctx.weekKey, ctx.publishedAt ? formatDateTime(ctx.publishedAt) : '—')}</span>
          <Link href="/weekly?mode=live" className="inline-flex items-center gap-1 font-medium hover:underline">
            ดูความคืบหน้าสดสัปดาห์นี้ (Live) <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }
  if (ctx.kind === 'live') {
    return (
      <div className={cx(base, 'border-warn-border bg-warn-bg text-warn-ink')}>
        <div className="mx-auto flex max-w-[var(--content-max)] flex-wrap items-center justify-between gap-2">
          <span>{viewerLiveNotice(liveWeekKey)}</span>
          {ctx.latestWeekKey ? (
            <Link href="/weekly" className="font-medium hover:underline">
              กลับไปดูสรุปรอบล่าสุด {ctx.latestWeekKey}
            </Link>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <div className={cx(base, 'border-border-default bg-subtle text-ink-secondary')}>
      <div className="mx-auto max-w-[var(--content-max)]">{MICROCOPY.noPublishedFallback}</div>
    </div>
  );
}

function CadenceAccordion({ payload, maskAliases }: { payload: ViewPayload; maskAliases: boolean }) {
  const withRoutine = payload.workstreams.filter((w) => w.routine_runs.length);
  const withCycle = payload.workstreams.filter((w) => w.cycles.length);
  if (!withRoutine.length && !withCycle.length) return null;
  return (
    <section data-present-anchor="cadence" className="flex flex-col gap-3">
      <p className="eyebrow-en">Operational cadence</p>
      {withRoutine.map((w) =>
        w.routine_runs.map((r) => (
          <details key={`${w.id}-${r.id ?? r.template_id}`} className="rounded-[8px] border border-border-default bg-surface px-5 py-3" open>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-[14px] font-semibold leading-[1.4] text-ink-primary">
              {w.name} · {r.template_name} <StatusPill domain="routine" value={r.status} />
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <RoutineConsistencyStrip history12w={r.history_12w} activeWeekKey={r.week_key} />
              <ol className="flex flex-col gap-1 text-[13px] leading-[1.55]">
                {[...r.step_states].sort((a, b) => a.order - b.order).map((s) => (
                  <li key={s.step_id} className={cx('flex items-start gap-1.5', s.checked ? 'text-ink-primary' : 'text-ink-tertiary')}>
                    {s.checked ? (
                      <Check size={13} strokeWidth={1.5} aria-label="เสร็จแล้ว" className="mt-1 shrink-0 text-ok-ink" />
                    ) : (
                      <span aria-label="ยังไม่ทำ" className="mt-[7px] size-1.5 shrink-0 rounded-full border border-ink-muted" />
                    )}
                    {s.order}. {s.title}
                  </li>
                ))}
              </ol>
              {r.notes ? <p className="max-w-[68ch] text-[13px] leading-[1.6] text-ink-secondary">หมายเหตุ: {r.notes}</p> : null}
            </div>
          </details>
        )),
      )}
      {withCycle.map((w) =>
        w.cycles.map((c) => (
          <details key={`${w.id}-${c.cycle_id}`} className="rounded-[8px] border border-border-default bg-surface px-5 py-3" open>
            <summary className="cursor-pointer text-[14px] font-semibold leading-[1.4] text-ink-primary">
              {w.name} · {c.name}{' '}
              <span className="ml-1 text-[12.5px] font-normal text-ink-secondary tabular-nums">
                Matched {c.summary.matched}/{c.summary.total} · Mismatch {c.summary.mismatch} · รอตรวจ {c.summary.not_checked}
              </span>
            </summary>
            <table className="mt-3 w-full border-collapse text-left text-[13px] leading-[1.45]">
              <thead>
                <tr className="border-b border-border-default text-[11px] font-semibold text-ink-secondary">
                  <th className="py-1.5 pr-3">Distributor</th>
                  <th className="py-1.5 pr-3">Stage</th>
                  <th className="py-1.5 pr-3">Recon</th>
                  <th className="py-1.5">Note</th>
                </tr>
              </thead>
              <tbody>
                {(c.entities as SnapshotCycleEntity[]).map((e) => {
                  const label = formatCycleEntityLabel(e, maskAliases);
                  return (
                    <tr key={e.id} className="border-b border-border-subtle">
                      <td className={cx('py-1.5 pr-3', maskAliases && 'font-mono')}>{label.primary}</td>
                      <td className="py-1.5 pr-3">{e.current_stage_label}</td>
                      <td className="py-1.5 pr-3">
                        <StatusPill domain="reconciliation" value={e.reconciliation_status} />
                      </td>
                      <td className="py-1.5 text-ink-secondary">{e.variance_note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </details>
        )),
      )}
    </section>
  );
}
