'use client';

import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { Modal } from '@/components/ui/modal';
import { StatusPill } from '@/components/ui/status-pill';
import { createWorkstreamAction, updateWorkstreamAction } from '@/lib/actions/workstreams';
import { useAction } from '@/lib/client/use-action';
import type { WorkstreamRow } from '@/types/database';

function CreateWorkstream() {
  const router = useRouter();
  const { run, error, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Plus size={14} strokeWidth={1.5} aria-hidden />สร้าง Workstream ใหม่</button>
      {open ? (
        <Modal title="สร้าง Workstream ใหม่" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => { e.preventDefault(); run(() => createWorkstreamAction({ name }), (d) => router.push(`/workstreams/${d.slug}`)); }} className="space-y-3">
            <label className="block"><span className="label">ชื่อ</span><input className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
            <ActionError message={error} />
            <button className="btn btn-primary" disabled={pending || !name.trim()}>สร้าง</button>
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
  const editable = canEdit && !meetingMode;
  const live = workstreams.filter((w) => w.status !== 'archived');
  const shown = showArchived ? workstreams.filter((w) => w.status === 'archived') : live;

  // Renumbers the whole list so duplicate sort_order values cannot block a move.
  const move = (index: number, delta: number) => {
    const next = [...live];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn btn-sm" aria-pressed={showArchived} onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'กลับไปที่ใช้งานอยู่' : 'ดูที่ Archive แล้ว'}</button>
        {editable ? <CreateWorkstream /> : null}
      </div>
      <ActionError message={error} />
      <ul className="grid gap-3 md:grid-cols-2">
        {shown.map((w, i) => (
          <li key={w.id} className="card p-4">
            <div className="flex items-start gap-2">
              <Link href={`/workstreams/${w.slug}`} className="section-title link min-w-0 flex-1 !text-ink-primary">{w.name}</Link>
              {editable && !showArchived ? (
                <span className="flex gap-1">
                  <button type="button" className="btn btn-sm" aria-label={`เลื่อน ${w.name} ขึ้น`} disabled={pending || i === 0} onClick={() => move(i, -1)}><ArrowUp size={13} strokeWidth={1.5} aria-hidden /></button>
                  <button type="button" className="btn btn-sm" aria-label={`เลื่อน ${w.name} ลง`} disabled={pending || i === shown.length - 1} onClick={() => move(i, 1)}><ArrowDown size={13} strokeWidth={1.5} aria-hidden /></button>
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-2"><StatusPill domain="health" value={w.health} /><StatusPill domain="workstream" value={w.status} /></div>
            <p className="caption mt-2">{w.current_phase || '—'} · <span className="tabular-nums">{w.progress_percent}%</span></p>
            {w.description ? <p className="mt-1 text-[13px] leading-[1.6] text-ink-secondary">{w.description}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
