'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, ImagePlus, Link2, Trash2 } from 'lucide-react';
import type { Deliverable } from '@/types/database';
import { deleteDeliverableAction } from '@/lib/actions/deliverables';
import { MICROCOPY } from '@/lib/domain/glossary';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner, Segmented, compactInputClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';
import { BeforeAfterSlider } from './before-after-slider';
import { QuickRedactModal } from './quick-redact-modal';
import { SignedDeliverableImage } from './signed-deliverable-image';

export type GalleryDeliverable = Pick<
  Deliverable,
  | 'id' | 'workstream_id' | 'title' | 'caption' | 'deliverable_type' | 'image_path' | 'before_image_path'
  | 'external_url' | 'week_key' | 'is_featured' | 'visibility' | 'captured_in_snapshot_id' | 'created_by' | 'created_at'
>;

type TypeFilter = 'all' | 'screenshot' | 'before_after' | 'link';

export function DeliverablesGallery({
  deliverables,
  signedUrls,
  workstreams,
  creatorNames,
  canEdit,
  isAdmin = false,
  defaultWorkstreamId,
  currentWeekKey,
  weekOptions,
}: {
  deliverables: GalleryDeliverable[];
  signedUrls: Record<string, string | null>;
  workstreams: { id: string; name: string }[];
  creatorNames: Record<string, string>;
  canEdit: boolean;
  isAdmin?: boolean;
  defaultWorkstreamId?: string;
  currentWeekKey: string;
  weekOptions: string[];
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const [wsFilter, setWsFilter] = useState('all');
  const [weekFilter, setWeekFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState<GalleryDeliverable | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editing = canEdit && !meetingMode;
  const wsName = useMemo(() => Object.fromEntries(workstreams.map((w) => [w.id, w.name])), [workstreams]);
  const weeks = useMemo(() => [...new Set(deliverables.map((d) => d.week_key))].sort().reverse(), [deliverables]);

  const visible = deliverables.filter(
    (d) =>
      // Meeting Mode unmounts team_internal items entirely (RF-4).
      !(meetingMode && d.visibility === 'team_internal') &&
      (wsFilter === 'all' || d.workstream_id === wsFilter) &&
      (weekFilter === 'all' || d.week_key === weekFilter) &&
      (typeFilter === 'all' || d.deliverable_type === typeFilter) &&
      (!featuredOnly || d.is_featured),
  );

  async function remove(d: GalleryDeliverable) {
    const captured = d.captured_in_snapshot_id !== null;
    const msg = captured
      ? 'ชิ้นงานนี้ถูกบันทึกในสรุปที่เผยแพร่แล้ว การลบจะทำให้ภาพในสรุปย้อนหลังหายไป (Emergency Purge) ยืนยันหรือไม่?'
      : 'ลบชิ้นงานนี้และไฟล์ภาพออกจากพื้นที่จัดเก็บ ยืนยันหรือไม่?';
    if (!window.confirm(msg)) return;
    const res = await deleteDeliverableAction({ id: d.id });
    if (!res.ok) return setError(res.error);
    setOpen(null);
    router.refresh();
  }

  const thumb = (d: GalleryDeliverable, className: string) =>
    d.deliverable_type === 'link' ? (
      <div className={cx('grid place-items-center bg-subtle', className)}>
        <Link2 size={22} strokeWidth={1.5} aria-hidden="true" className="text-ink-muted" />
      </div>
    ) : (
      <SignedDeliverableImage
        source="deliverable"
        sourceId={d.id}
        path={d.image_path!}
        initialSignedUrl={signedUrls[d.image_path!] ?? null}
        alt={d.title}
        meetingMode={meetingMode}
        className={cx('object-cover object-top', className)}
      />
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="กรอง Workstream" className={compactInputClass} value={wsFilter} onChange={(e) => setWsFilter(e.target.value)}>
          <option value="all">ทุก Workstream</option>
          {workstreams.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select aria-label="กรองสัปดาห์" className={cx(compactInputClass, 'font-mono tabular-nums')} value={weekFilter} onChange={(e) => setWeekFilter(e.target.value)}>
          <option value="all">ทุกสัปดาห์</option>
          {weeks.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
        <Segmented<TypeFilter>
          label="ประเภท"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: 'all', label: 'ทั้งหมด' },
            { value: 'screenshot', label: 'Screenshot' },
            { value: 'before_after', label: 'Before / After' },
            { value: 'link', label: 'Link' },
          ]}
        />
        <label className="flex items-center gap-1.5 text-[13px] leading-[1.45] text-ink-secondary">
          <input type="checkbox" checked={featuredOnly} onChange={(e) => setFeaturedOnly(e.target.checked)} className="accent-[var(--accent-primary)]" />
          Featured เท่านั้น
        </label>
        {editing ? (
          <Button variant="primary" className="ml-auto" onClick={() => setUploading(true)}>
            <ImagePlus size={15} strokeWidth={1.5} aria-hidden="true" /> อัปโหลด / วางภาพ (Ctrl+V)
          </Button>
        ) : null}
      </div>

      {error ? <ErrorBanner>{error}</ErrorBanner> : null}

      {visible.length === 0 ? (
        <EmptyState
          title={deliverables.length === 0 ? MICROCOPY.noDeliverables : 'ไม่พบชิ้นงานตามตัวกรองที่เลือก'}
          action={editing && deliverables.length === 0 ? <Button onClick={() => setUploading(true)}>{MICROCOPY.uploadDeliverable}</Button> : undefined}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => (d.deliverable_type === 'link' && !editing ? window.open(d.external_url!, '_blank', 'noopener') : setOpen(d))}
                className={cx(
                  'group flex w-full flex-col overflow-hidden rounded-[8px] border bg-surface text-left transition-colors duration-[120ms] hover:border-border-strong',
                  d.visibility === 'team_internal' ? 'border-dashed border-internal-border' : 'border-border-default',
                )}
              >
                {thumb(d, 'aspect-[16/10] w-full border-b border-border-subtle')}
                <span className="flex flex-col gap-1.5 px-4 py-3">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate py-[2px] text-[13.5px] font-medium leading-[1.45] text-ink-primary group-hover:underline">
                      {d.title}
                    </span>
                    {d.visibility === 'team_internal' ? <StatusPill domain="visibilityBadge" value="team_internal" /> : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-[12px] leading-[1.45] text-ink-tertiary">
                    <span>{wsName[d.workstream_id] ?? '—'}</span>
                    <span className="font-mono tabular-nums">{d.week_key}</span>
                    {d.deliverable_type === 'before_after' ? <span>Before / After</span> : null}
                    {d.is_featured ? <span className="font-medium text-accent">Featured</span> : null}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <Modal title={`${wsName[open.workstream_id] ?? ''} · ${open.week_key} · ${open.title}`} onClose={() => setOpen(null)} width="max-w-[1160px]">
          <div className="flex flex-col gap-3">
            {open.deliverable_type === 'before_after' && open.before_image_path ? (
              <BeforeAfterSlider
                title={open.title}
                caption={open.caption}
                onClose={() => setOpen(null)}
                before={
                  <SignedDeliverableImage source="deliverable" sourceId={open.id} path={open.before_image_path} initialSignedUrl={signedUrls[open.before_image_path] ?? null} alt={`${open.title} (Before)`} meetingMode={meetingMode} />
                }
                after={
                  <SignedDeliverableImage source="deliverable" sourceId={open.id} path={open.image_path!} initialSignedUrl={signedUrls[open.image_path!] ?? null} alt={`${open.title} (After)`} meetingMode={meetingMode} />
                }
              />
            ) : open.deliverable_type === 'screenshot' ? (
              <>
                {thumb(open, 'w-full rounded-[8px] border border-border-default')}
                {open.caption ? <p className="max-w-[68ch] text-[13.5px] leading-[1.65] text-ink-secondary">{open.caption}</p> : null}
              </>
            ) : (
              <p className="text-[13.5px] leading-[1.65] text-ink-secondary">{open.caption}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-[12px] leading-[1.45] text-ink-tertiary">
              <span>โดย {open.created_by ? (creatorNames[open.created_by] ?? '—') : '—'}</span>
              <span className="flex items-center gap-2">
                {open.external_url ? (
                  <a href={open.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                    เปิดลิงก์ <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
                  </a>
                ) : null}
                {editing && (open.captured_in_snapshot_id === null || isAdmin) ? (
                  <Button size="sm" variant="danger" onClick={() => remove(open)}>
                    <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" /> ลบ
                  </Button>
                ) : null}
              </span>
            </div>
          </div>
        </Modal>
      ) : null}

      {uploading ? (
        <QuickRedactModal
          workstreams={workstreams}
          defaultWorkstreamId={defaultWorkstreamId ?? (wsFilter !== 'all' ? wsFilter : undefined)}
          defaultWeekKey={currentWeekKey}
          weekOptions={weekOptions}
          onClose={() => setUploading(false)}
          onUploaded={() => {
            setUploading(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
