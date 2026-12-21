'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import type { Workstream } from '@/types/database';
import { createWorkstreamAction, updateWorkstreamAction } from '@/lib/actions/workstreams';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { ErrorBanner, Field, inputClass, textareaClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';

export type ListWorkstream = Pick<Workstream, 'id' | 'slug' | 'name' | 'description' | 'status' | 'health' | 'current_phase' | 'progress_percent' | 'sort_order'> & {
  open_issues: number;
  active_tasks: number;
};

/** Portfolio grid (§5.3G). Reordering uses up/down buttons (keyboard friendly) instead of drag handles. */
export function WorkstreamList({ workstreams, canEdit }: { workstreams: ListWorkstream[]; canEdit: boolean }) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const editing = canEdit && !meetingMode;
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const live = workstreams.filter((w) => w.status !== 'archived').sort((a, b) => a.sort_order - b.sort_order);
  const archived = workstreams.filter((w) => w.status === 'archived');
  const shown = showArchived ? [...live, ...archived] : live;

  function move(i: number, dir: -1 | 1) {
    const a = live[i];
    const b = live[i + dir];
    if (!a || !b) return;
    startTransition(async () => {
      setError(null);
      const r1 = await updateWorkstreamAction({ id: a.id, sort_order: b.sort_order });
      const r2 = await updateWorkstreamAction({ id: b.id, sort_order: a.sort_order });
      if (!r1.ok || !r2.ok) setError((!r1.ok && r1.error) || (!r2.ok && r2.error) || 'จัดลำดับไม่สำเร็จ');
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {archived.length ? (
          <label className="flex items-center gap-1.5 text-[13px] leading-[1.45] text-ink-secondary">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="accent-[var(--accent-primary)]" />
            แสดงที่ Archived ({archived.length})
          </label>
        ) : null}
        {editing ? (
          <Button variant="primary" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus size={15} strokeWidth={1.5} aria-hidden="true" /> สร้าง Workstream ใหม่
          </Button>
        ) : null}
      </div>
      {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {shown.map((w) => {
          const idx = live.indexOf(w);
          return (
            <li key={w.id} className="flex flex-col rounded-[8px] border border-border-default bg-surface transition-colors duration-[120ms] hover:border-border-strong">
              <Link href={`/workstreams/${w.slug}`} className="group flex flex-1 flex-col gap-2 px-5 py-4">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold leading-[1.4] text-ink-primary group-hover:underline">{w.name}</span>
                  <StatusPill domain="health" value={w.health} />
                  {w.status !== 'active' ? <StatusPill domain="workstreamStatus" value={w.status} /> : null}
                </span>
                <span className="text-[12.5px] leading-[1.45] text-ink-tertiary">{w.current_phase || '—'}</span>
                <span className="flex items-center gap-2">
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-inset">
                    <span className="block h-full bg-accent" style={{ width: `${w.progress_percent}%` }} />
                  </span>
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-ink-primary">{w.progress_percent}%</span>
                </span>
                <span className="line-clamp-2 text-[13px] leading-[1.6] text-ink-secondary">{w.description}</span>
                <span className="flex gap-4 text-[12px] text-ink-tertiary">
                  <span>
                    งานสัปดาห์นี้ <span className="font-mono tabular-nums text-ink-secondary">{w.active_tasks}</span>
                  </span>
                  <span>
                    ปัญหาเปิดอยู่ <span className="font-mono tabular-nums text-ink-secondary">{w.open_issues}</span>
                  </span>
                </span>
              </Link>
              {editing && idx >= 0 ? (
                <div className="flex justify-end gap-1 border-t border-border-subtle px-3 py-1.5">
                  <Button size="sm" variant="ghost" aria-label={`เลื่อน ${w.name} ขึ้น`} disabled={pending || idx === 0} onClick={() => move(idx, -1)}>
                    <ArrowUp size={14} strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={`เลื่อน ${w.name} ลง`} disabled={pending || idx === live.length - 1} onClick={() => move(idx, 1)}>
                    <ArrowDown size={14} strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {creating ? (
        <CreateWorkstreamModal
          nextSortOrder={(live[live.length - 1]?.sort_order ?? 0) + 1}
          onClose={() => setCreating(false)}
          onCreated={(slug) => router.push(`/workstreams/${slug}`)}
        />
      ) : null}
    </div>
  );
}

const toSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function CreateWorkstreamModal({ nextSortOrder, onClose, onCreated }: { nextSortOrder: number; onClose: () => void; onCreated: (slug: string) => void }) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const effectiveSlug = slugTouched ? slug : toSlug(name);

  async function save() {
    setBusy(true);
    const res = await createWorkstreamAction({ name, slug: effectiveSlug, description, sort_order: nextSortOrder });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onCreated(effectiveSlug);
  }

  return (
    <Modal
      title="สร้าง Workstream ใหม่"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={save} disabled={busy || !name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(effectiveSlug)}>
            สร้าง
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="ชื่อ Workstream" htmlFor="new-ws-name">
          <input id="new-ws-name" className={inputClass} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Slug (ใช้ใน URL)" htmlFor="new-ws-slug" hint="ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และขีด เช่น warehouse-dashboard">
          <input
            id="new-ws-slug"
            className={`${inputClass} font-mono`}
            value={effectiveSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </Field>
        <Field label="คำอธิบาย" htmlFor="new-ws-desc">
          <textarea id="new-ws-desc" rows={3} className={textareaClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
