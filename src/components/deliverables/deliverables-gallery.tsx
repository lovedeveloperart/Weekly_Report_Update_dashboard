'use client';

import { ArrowUpRight, Star, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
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
    <SignedDeliverableImage source={source} sourceId={sourceId ?? d.id} path={path} initialSignedUrl={signedUrls[path] ?? null} alt={alt} className={className} meetingMode={meetingMode} />
  );

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((d) => (
          <li key={d.id} className={`card overflow-hidden ${d.visibility === 'team_internal' ? 'internal-row' : ''}`}>
            {d.image_path ? (
              <button type="button" className="block w-full cursor-zoom-in" onClick={() => setOpen(d)} aria-label={`เปิดดู ${d.title}`}>
                {image(d, d.image_path, 'aspect-[16/10] w-full object-cover')}
              </button>
            ) : d.external_url ? (
              <a href={d.external_url} target="_blank" rel="noreferrer" className="flex aspect-[16/10] items-center justify-center bg-subtle text-accent">
                <ArrowUpRight size={24} strokeWidth={1.5} aria-label="เปิดลิงก์ภายนอก" />
              </a>
            ) : null}
            <div className="p-3">
              <p className="text-[13px] font-medium leading-[1.5]">{d.title}</p>
              <p className="caption">{d.workstream_name} · <span className="font-mono tabular-nums">{d.week_key}</span></p>
              {d.caption ? <p className="caption mt-1">{d.caption}</p> : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {d.deliverable_type === 'before_after' ? <span className="eyebrow">Before / After</span> : null}
                {d.visibility === 'team_internal' ? <InternalBadge /> : null}
                {!meetingMode && onToggleFeatured && d.visibility !== 'team_internal' ? (
                  <button type="button" className="btn btn-sm" aria-pressed={d.is_featured} onClick={() => onToggleFeatured(d)}>
                    <Star size={13} strokeWidth={1.5} aria-hidden fill={d.is_featured ? 'currentColor' : 'none'} />
                    {d.is_featured ? 'ภาพแนะนำ' : 'ตั้งเป็นภาพแนะนำ'}
                  </button>
                ) : null}
                {!meetingMode && onDelete ? (
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => onDelete(d)} aria-label={`ลบ ${d.title}`}>
                    <Trash2 size={13} strokeWidth={1.5} aria-hidden />
                  </button>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {open?.image_path ? (
        <Modal title={open.title} onClose={() => setOpen(null)} wide>
          {open.before_image_path && signedUrls[open.before_image_path] && signedUrls[open.image_path] ? (
            <BeforeAfterSlider beforeUrl={signedUrls[open.before_image_path]!} afterUrl={signedUrls[open.image_path]!} title={open.title} caption={open.caption} externalUrl={open.external_url} />
          ) : (
            <>
              {image(open, open.image_path, 'w-full')}
              {open.before_image_path ? image(open, open.before_image_path, 'mt-2 w-full', `Before: ${open.title}`) : null}
              <p className="caption mt-2">{open.caption}</p>
              {open.external_url ? <a className="link" href={open.external_url} target="_blank" rel="noreferrer">เปิดลิงก์</a> : null}
            </>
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
    <div className="space-y-3">
      {editable && workstreams.length ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <QuickRedactModal workstreams={workstreams} defaultWorkstreamId={defaultWorkstreamId} defaultWeekKey={currentWeekKey} />
        </div>
      ) : null}
      {error ? <p role="alert" className="text-[12px] text-crit-ink">{error}</p> : null}
      {deliverables.length === 0 ? (
        <EmptyState title={editable ? MICROCOPY.noDeliverables : 'ยังไม่มีภาพชิ้นงาน'} />
      ) : (
        <DeliverableCards
          items={deliverables}
          signedUrls={signedUrls}
          onToggleFeatured={canEdit ? (d) => run(() => setDeliverableFeaturedAction(d.id, !d.is_featured)) : undefined}
          onDelete={canEdit ? (d) => { if (window.confirm(`ลบชิ้นงาน "${d.title}" ?`)) run(() => deleteDeliverableAction(d.id)); } : undefined}
        />
      )}
    </div>
  );
}
