'use client';

import { FileEdit } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { Modal } from '@/components/ui/modal';
import { prepareWeeklyDraftAction, publishWeeklySnapshotAction, updatePublishedNotesAction } from '@/lib/actions/snapshots';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY } from '@/lib/domain/glossary';
import { formatBangkokDateTime } from '@/lib/domain/iso-week';
import type { SnapshotInternalNotesRow, SnapshotPayloadV1, WeeklySnapshotRow } from '@/types/database';

// useRouter is only needed after an action, so it lives in the components that are mounted
// for the team and never for viewers or Meeting Mode.

export function PrepareDraftButton({ weeks }: { weeks: string[] }) {
  const router = useRouter();
  const { run, error, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState(weeks[0] ?? '');
  if (!weeks.length) return null;
  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>{MICROCOPY.prepareDraft}</button>
      {open ? (
        <Modal title={MICROCOPY.prepareDraft} onClose={() => setOpen(false)}>
          <fieldset className="space-y-2">
            <legend className="label">เลือกสัปดาห์ (สัปดาห์นี้ หรือสัปดาห์ก่อนที่ยังไม่เผยแพร่)</legend>
            {weeks.map((w) => (
              <label key={w} className="flex items-center gap-2 font-mono">
                <input type="radio" name="draft-week" checked={week === w} onChange={() => setWeek(w)} />
                {w}
              </label>
            ))}
          </fieldset>
          <ActionError message={error} />
          <button type="button" className="btn btn-primary mt-3" disabled={pending} onClick={() => run(() => prepareWeeklyDraftAction(week), (d) => { setOpen(false); router.push(`/weekly/${d.week_key}`); })}>สร้าง Draft</button>
        </Modal>
      ) : null}
    </>
  );
}

function publishCounts(snapshot: WeeklySnapshotRow, internal: SnapshotPayloadV1 | null) {
  const all = [...snapshot.leadership_payload.workstreams, ...(internal?.workstreams ?? [])];
  const sum = (pick: (w: SnapshotPayloadV1['workstreams'][number]) => unknown[] | undefined) =>
    all.reduce((n, w) => n + (pick(w)?.length ?? 0), 0);
  return {
    done: sum((w) => w.completed_tasks) + sum((w) => w.resolved_issues),
    carry: sum((w) => w.active_tasks) + sum((w) => w.open_issues),
    issues: sum((w) => w.open_issues),
  };
}

export function SnapshotControls({ snapshot, internalNotes }: { snapshot: WeeklySnapshotRow; internalNotes: SnapshotInternalNotesRow | null }) {
  const { setMeetingMode } = useMeetingMode();
  const { run, error, pending } = useAction();
  const [modal, setModal] = useState<'edit' | 'publish' | null>(null);
  const [headline, setHeadline] = useState(snapshot.headline);
  const [notes, setNotes] = useState(internalNotes?.notes ?? '');
  const [featured, setFeatured] = useState(snapshot.featured_deliverable_ids ?? []);
  const draft = snapshot.status === 'draft';
  const counts = publishCounts(snapshot, internalNotes?.internal_payload ?? null);
  const headlineOk = (snapshot.headline ?? '').trim().length >= 5;
  const edited =
    !draft && snapshot.published_at && new Date(snapshot.updated_at).getTime() > new Date(snapshot.published_at).getTime() + 60_000;

  const open = (next: 'edit' | 'publish') => {
    setHeadline(snapshot.headline);
    setNotes(internalNotes?.notes ?? '');
    setFeatured(snapshot.featured_deliverable_ids ?? []);
    setModal(next);
  };

  return (
    <div className={draft ? 'rounded-[8px] border border-warn-border bg-warn-bg p-3' : ''}>
      {draft ? (
        <p className="mb-2 flex items-start gap-2 text-[13px] leading-[1.55] text-warn-ink">
          <FileEdit size={15} strokeWidth={1.5} aria-hidden className="mt-0.5 shrink-0" />
          Draft · {snapshot.week_key} — เฉพาะทีมที่มองเห็น (Leadership ยังไม่เห็นจนกว่าจะเผยแพร่)
        </p>
      ) : edited ? (
        <p className="caption mb-2">แก้ไขหมายเหตุล่าสุดเมื่อ {formatBangkokDateTime(snapshot.updated_at)}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {draft ? (
          <>
            <button type="button" className="btn btn-sm" onClick={() => open('edit')}>แก้ Headline และโน้ต</button>
            <button type="button" className="btn btn-sm" onClick={() => setMeetingMode(true)}>Preview Meeting Mode</button>
            <button type="button" className="btn btn-sm" disabled={pending} onClick={() => run(() => prepareWeeklyDraftAction(snapshot.week_key))}>{MICROCOPY.refreshDraft}</button>
            <button type="button" className="btn btn-primary btn-sm ml-auto" onClick={() => open('publish')}>{MICROCOPY.publish}</button>
          </>
        ) : (
          <button type="button" className="btn btn-sm" onClick={() => open('edit')}>{MICROCOPY.editPublished}</button>
        )}
      </div>
      <ActionError message={modal ? '' : error} />

      {modal === 'publish' ? (
        <Modal title={MICROCOPY.publish} onClose={() => setModal(null)}>
          {headlineOk ? (
            <p className="leading-[1.65]">
              ยืนยันเผยแพร่สรุป {snapshot.week_key}? ปิดงาน {counts.done} รายการ · ยกยอดงานค้าง {counts.carry} รายการ (+1 สัปดาห์) · ปัญหาเปิดอยู่ {counts.issues} รายการ (ไม่รวมงานใน Backlog และ Workstream ที่ Archived)
            </p>
          ) : (
            <p role="alert" className="text-crit-ink">กรุณาใส่ Headline อย่างน้อย 5 ตัวอักษรก่อนเผยแพร่</p>
          )}
          <p className="caption mt-1">ตัวเลขนับจาก Draft ล่าสุด ระบบจะคำนวณใหม่อีกครั้ง ณ เวลาเผยแพร่</p>
          <ActionError message={error} />
          <button type="button" className="btn btn-primary mt-3" disabled={pending || !headlineOk} onClick={() => run(() => publishWeeklySnapshotAction(snapshot.id), () => setModal(null))}>ยืนยันเผยแพร่</button>
        </Modal>
      ) : null}

      {modal === 'edit' ? (
        <Modal title={draft ? 'แก้ Headline และโน้ต' : MICROCOPY.editPublished} onClose={() => setModal(null)}>
          <div className="space-y-3">
            {draft ? null : <p className="caption">สถานะยังคง Published และข้อมูลผลงาน/ตัวเลขที่บันทึกไว้จะไม่เปลี่ยนแปลง (ไม่นับค้างรอบซ้ำ)</p>}
            <label className="block"><span className="label">Weekly Headline (ผู้บริหารเห็น — ห้ามระบุจำนวนเงิน)</span>
              <textarea className="input min-h-20" maxLength={300} value={headline} onChange={(e) => setHeadline(e.target.value)} />
            </label>
            <label className="block"><span className="label">โน้ตภายในทีม (ผู้บริหารไม่เห็น)</span>
              <textarea className="input min-h-24" maxLength={8000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            {snapshot.leadership_payload.deliverables.length ? (
              <fieldset>
                <legend className="label">ภาพแนะนำ</legend>
                {snapshot.leadership_payload.deliverables.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-[13px] leading-[1.6]">
                    <input type="checkbox" checked={featured.includes(d.id)} onChange={(e) => setFeatured(e.target.checked ? [...featured, d.id] : featured.filter((id) => id !== d.id))} />
                    {d.title}
                  </label>
                ))}
              </fieldset>
            ) : null}
            <ActionError message={error} />
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => run(() => updatePublishedNotesAction({ snapshot_id: snapshot.id, headline: headline.trim() || undefined, featured_deliverable_ids: featured, notes }), () => setModal(null))}>บันทึก</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
