'use client';

import { ArrowUpRight, Star, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { InternalBadge } from '@/components/ui/status-pill';
import { deleteDeliverableAction, setDeliverableFeaturedAction } from '@/lib/actions/deliverables';
import { MICROCOPY } from '@/lib/domain/glossary';
import type { SnapshotDeliverable, Visibility } from '@/types/database';
import { BeforeAfterSlider } from './before-after-slider';
import { QuickRedactModal } from './quick-redact-modal';
import { SignedDeliverableImage } from './signed-deliverable-image';

export type GalleryItem = Omit<SnapshotDeliverable, 'created_by' | 'created_at'> & { visibility?: Visibility };

export function DeliverableCards({
  items,
  signedUrls,
  source = 'deliverable',
  sourceId,
  onToggleFeatured,
  onDelete,
}: {
  items: GalleryItem[];
  signedUrls: Record<string, string | null>;
  source?: 'deliverable' | 'snapshot';
  /** Snapshot id when `source` is `snapshot`; otherwise each item's own id is used. */
  sourceId?: string;
  onToggleFeatured?: (item: GalleryItem) => void;
  onDelete?: (item: GalleryItem) => void;
}) {
  const { meetingMode } = useMeetingMode();
  const [open, setOpen] = useState<GalleryItem | null>(null);
  const visible = meetingMode ? items.filter((d) => d.visibility !== 'team_internal') : items;
  const image = (d: GalleryItem, path: string, className: string, alt = d.title) => (
    <SignedDeliverableImage
      source={source}
      sourceId={sourceId ?? d.id}
      path={path}
      initialSignedUrl={signedUrls[path] ?? null}
      alt={alt}
      className={className}
      meetingMode={meetingMode}
    />
  );

  return (
    <>
      <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((d) => {
          const isInternal = d.visibility === 'team_internal';
          return (
            <li
              key={d.id}
              className={`card flex flex-col overflow-hidden transition-colors duration-[140ms] ${
                isInternal ? 'border-internal-border bg-internal-bg' : 'hover:border-border-strong'
              }`}
            >
              {d.image_path ? (
                <button
                  type="button"
                  className="group block w-full cursor-zoom-in overflow-hidden border-b border-border-subtle bg-subtle"
                  onClick={() => setOpen(d)}
                  aria-label={`เปิดดู ${d.title}`}
                >
                  {image(d, d.image_path, 'aspect-[16/10] w-full object-cover transition-transform duration-[260ms] ease-[var(--ease-fluid)] group-hover:scale-[1.025] motion-reduce:group-hover:scale-100')}
                </button>
              ) : d.external_url ? (
                <a
                  href={d.external_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex aspect-[16/10] flex-col items-center justify-center gap-1.5 border-b border-border-subtle bg-subtle text-accent transition-colors hover:bg-accent-tint"
                >
                  <ArrowUpRight size={22} strokeWidth={1.6} aria-label="เปิดลิงก์ภายนอก" />
                  <span className="text-[12px] font-medium">เปิดลิงก์ภายนอก</span>
                </a>
              ) : null}

              <div className="flex flex-1 flex-col gap-2.5 p-5">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 text-[14px] font-semibold leading-[1.45] text-ink-primary">
                      {d.title}
                    </p>
                    {d.deliverable_type === 'before_after' ? (
                      <span className="shrink-0 rounded-full border border-accent-border bg-accent-tint px-2 py-[2px] font-mono text-[10px] font-semibold text-accent">
                        Before / After
                      </span>
                    ) : null}
                  </div>
                  <p className="caption">
                    {d.workstream_name} · <span className="font-mono tabular-nums">{d.week_key}</span>
                  </p>
                  {d.caption ? <p className="caption pt-1 leading-[1.55] text-ink-secondary">{d.caption}</p> : null}
                </div>

                {isInternal || (!meetingMode && (onToggleFeatured || onDelete)) ? (
                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                    {isInternal ? <InternalBadge /> : null}
                    {!meetingMode && onToggleFeatured && !isInternal ? (
                      <button
                        type="button"
                        className={`btn btn-sm btn-pill ${d.is_featured ? 'border-warn-border bg-warn-bg text-warn-ink' : ''}`}
                        aria-pressed={d.is_featured}
                        onClick={() => onToggleFeatured(d)}
                      >
                        <Star size={13} strokeWidth={1.65} aria-hidden fill={d.is_featured ? 'currentColor' : 'none'} />
                        {d.is_featured ? 'ภาพแนะนำ' : 'ตั้งเป็นภาพแนะนำ'}
                      </button>
                    ) : null}
                    {!meetingMode && onDelete ? (
                      <button
                        type="button"
                        className="btn btn-danger btn-icon ml-auto"
                        onClick={() => onDelete(d)}
                        aria-label={`ลบ ${d.title}`}
                      >
                        <Trash2 size={14} strokeWidth={1.6} aria-hidden />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {open?.image_path ? (
        <Modal title={open.title} onClose={() => setOpen(null)} wide>
          {open.before_image_path && signedUrls[open.before_image_path] && signedUrls[open.image_path] ? (
            <BeforeAfterSlider
              beforeUrl={signedUrls[open.before_image_path]!}
              afterUrl={signedUrls[open.image_path]!}
              title={open.title}
              caption={open.caption}
              externalUrl={open.external_url}
            />
          ) : (
            <div className="space-y-3">
              {image(open, open.image_path, 'w-full rounded-[8px] border border-border-default')}
              {open.before_image_path
                ? image(open, open.before_image_path, 'w-full rounded-[8px] border border-border-default', `Before: ${open.title}`)
                : null}
              {open.caption || open.external_url ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="caption">{open.caption}</p>
                  {open.external_url ? (
                    <a className="link inline-flex items-center gap-1 text-[12.5px]" href={open.external_url} target="_blank" rel="noreferrer">
                      เปิดลิงก์
                      <ArrowUpRight size={13} strokeWidth={1.6} aria-hidden />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </Modal>
      ) : null}
    </>
  );
}

export function DeliverablesGallery({
  deliverables,
  signedUrls,
  workstreams,
  canEdit,
  defaultWorkstreamId,
  currentWeekKey,
}: {
  deliverables: GalleryItem[];
  signedUrls: Record<string, string | null>;
  workstreams: Array<{ id: string; name: string }>;
  canEdit: boolean;
  defaultWorkstreamId?: string;
  currentWeekKey: string;
}) {
  const { meetingMode } = useMeetingMode();
  const [error, setError] = useState('');
  const [, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const result = await fn();
      setError(result.ok ? '' : (result.error ?? ''));
    });
  const editable = canEdit && !meetingMode;

  return (
    <div className="space-y-4">
      {editable && workstreams.length ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <QuickRedactModal
            workstreams={workstreams}
            defaultWorkstreamId={defaultWorkstreamId}
            defaultWeekKey={currentWeekKey}
          />
        </div>
      ) : null}
      <ActionError message={error} />
      {deliverables.length === 0 ? (
        <EmptyState title={editable ? MICROCOPY.noDeliverables : 'ยังไม่มีภาพชิ้นงาน'} />
      ) : (
        <DeliverableCards
          items={deliverables}
          signedUrls={signedUrls}
          onToggleFeatured={canEdit ? (d) => run(() => setDeliverableFeaturedAction(d.id, !d.is_featured)) : undefined}
          onDelete={
            canEdit
              ? (d) => {
                  if (window.confirm(`ลบชิ้นงาน "${d.title}" ?`)) run(() => deleteDeliverableAction(d.id));
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
