'use client';

import { Archive, ArrowDown, ArrowUp, GripVertical, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';
import { createWorkstreamAction, updateWorkstreamAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import type { WorkstreamRow } from '@/types/database';

const BAR_COLOR = {
  on_track: 'bg-ok-dot',
  at_risk: 'bg-warn-dot',
  blocked: 'bg-crit-dot',
} as const;

function CreateWorkstream() {
  const router = useRouter();
  const { run, error, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        <Plus size={14} strokeWidth={1.7} aria-hidden />
        สร้าง Workstream ใหม่
      </button>
      {open ? (
        <Modal title="สร้าง Workstream ใหม่" onClose={() => setOpen(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => createWorkstreamAction({ name }),
                (d) => router.push(`/workstreams/${d.slug}`),
              );
            }}
            className="space-y-4"
          >
            <label className="block">
              <span className="label">ชื่อโปรเจกต์ / Workstream</span>
              <input
                className="input"
                placeholder="เช่น Vendor Quality Pipeline"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </label>
            <ActionError message={error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setOpen(false)}>ยกเลิก</button>
              <button className="btn btn-primary" disabled={pending || !name.trim()}>สร้าง</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

export function WorkstreamList({ workstreams, canEdit }: { workstreams: WorkstreamRow[]; canEdit: boolean }) {
  const { meetingMode } = useMeetingMode();
  const { run, error, pending } = useAction();
  const [showArchived, setShowArchived] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const editable = canEdit && !meetingMode;
  const live = workstreams.filter((w) => w.status !== 'archived');
  const shown = showArchived ? workstreams.filter((w) => w.status === 'archived') : live;

  // Renumbers the whole list so duplicate sort_order values cannot block a move.
  const reorder = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= live.length || toIndex >= live.length) {
      return;
    }
    const next = [...live];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    run(async () => {
      for (const [i, w] of next.entries()) {
        if (w.sort_order === i + 1) continue;
        const result = await updateWorkstreamAction(w.id, { sort_order: i + 1 });
        if (!result.ok) return result;
      }
      return { ok: true as const, data: null };
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="segmented" role="group" aria-label="กรองสถานะ Workstream">
          <button
            type="button"
            className="segmented-item"
            aria-pressed={!showArchived}
            onClick={() => setShowArchived(false)}
          >
            ใช้งานอยู่ ({live.length})
          </button>
          <button
            type="button"
            className="segmented-item"
            aria-pressed={showArchived}
            onClick={() => setShowArchived(true)}
          >
            <Archive size={13} strokeWidth={1.6} aria-hidden />
            Archive ({workstreams.length - live.length})
          </button>
        </div>
        {editable ? <CreateWorkstream /> : null}
      </div>

      <ActionError message={error} />

      {shown.length === 0 ? (
        <EmptyState title={showArchived ? 'ไม่มี Workstream ที่ Archive ไว้' : 'ยังไม่มี Workstream'} />
      ) : (
        <ul className="grid gap-3.5 md:grid-cols-2">
          {shown.map((w, i) => {
            const draggable = editable && !showArchived && !pending;
            const isDragging = dragIndex === i;
            const isOver = overIndex === i && dragIndex !== null && dragIndex !== i;

            return (
              <li
                key={w.id}
                draggable={draggable}
                onDragStart={
                  draggable
                    ? (e) => {
                        setDragIndex(i);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(i));
                      }
                    : undefined
                }
                onDragOver={
                  draggable
                    ? (e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (overIndex !== i) setOverIndex(i);
                      }
                    : undefined
                }
                onDragLeave={() => {
                  if (overIndex === i) setOverIndex(null);
                }}
                onDrop={
                  draggable
                    ? (e) => {
                        e.preventDefault();
                        const from = dragIndex ?? Number(e.dataTransfer.getData('text/plain'));
                        setDragIndex(null);
                        setOverIndex(null);
                        if (Number.isInteger(from)) reorder(from, i);
                      }
                    : undefined
                }
                onDragEnd={() => {
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                className={`card flex flex-col gap-3 p-5 transition-[border-color,background-color,opacity,transform,box-shadow] duration-[180ms] ease-[var(--ease-editorial)] ${
                  isDragging ? 'scale-[0.985] opacity-55 shadow-[var(--shadow-popover)]' : ''
                } ${isOver ? 'border-accent ring-2 ring-accent/20' : 'hover:border-border-strong'}`}
              >
                <div className="flex items-start gap-2">
                  {draggable ? (
                    <span
                      className="mt-0.5 cursor-grab text-ink-muted hover:text-ink-secondary active:cursor-grabbing"
                      title="ลากเพื่อเรียงลำดับ"
                      aria-hidden
                    >
                      <GripVertical size={16} strokeWidth={1.6} />
                    </span>
                  ) : null}
                  <Link
                    href={`/workstreams/${w.slug}`}
                    className="min-w-0 flex-1 text-[16px] font-semibold leading-[1.4] text-ink-primary underline-offset-[3px] hover:text-accent hover:underline"
                  >
                    {w.name}
                  </Link>
                  {editable && !showArchived ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`เลื่อน ${w.name} ขึ้น`}
                        disabled={pending || i === 0}
                        onClick={() => reorder(i, i - 1)}
                      >
                        <ArrowUp size={14} strokeWidth={1.6} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`เลื่อน ${w.name} ลง`}
                        disabled={pending || i === shown.length - 1}
                        onClick={() => reorder(i, i + 1)}
                      >
                        <ArrowDown size={14} strokeWidth={1.6} aria-hidden />
                      </button>
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill domain="health" value={w.health} />
                  <StatusPill domain="workstream" value={w.status} />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="caption min-w-0 truncate">{w.current_phase || '—'}</p>
                    <span className="font-mono text-[13px] font-semibold tabular-nums text-ink-primary">
                      {w.progress_percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-inset" aria-hidden>
                    <span
                      className={`progress-fill block h-full rounded-full ${BAR_COLOR[w.health]}`}
                      style={{ width: `${Math.max(0, Math.min(100, w.progress_percent))}%` }}
                    />
                  </div>
                </div>

                {w.description ? (
                  <p className="max-w-[65ch] text-[13px] leading-[1.6] text-ink-secondary">{w.description}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
