'use client';

import { FileEdit, Presentation, RefreshCw, Send } from 'lucide-react';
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
      <button type="button" className="btn btn-primary btn-sm btn-pill" onClick={() => setOpen(true)}>
        <FileEdit size={14} strokeWidth={1.65} aria-hidden />
        {MICROCOPY.prepareDraft}
      </button>
      {open ? (
        <Modal title={MICROCOPY.prepareDraft} onClose={() => setOpen(false)}>
          <fieldset className="space-y-2">
            <legend className="label">เลือกสัปดาห์ (สัปดาห์นี้ หรือสัปดาห์ก่อนที่ยังไม่เผยแพร่)</legend>
            {weeks.map((w) => (
              <label
                key={w}
                className={`flex cursor-pointer items-center gap-2.5 rounded-[12px] border px-3.5 py-2.5 font-mono text-[13px] transition-colors ${
                  week === w ? 'border-accent bg-accent-tint font-medium text-accent' : 'border-border-default hover:bg-row-hover'
                }`}
              >
                <input
                  type="radio"
                  name="draft-week"
                  className="accent-[var(--accent-primary)]"
                  checked={week === w}
                  onChange={() => setWeek(w)}
                />
                {w}
              </label>
            ))}
          </fieldset>
          <ActionError message={error} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setOpen(false)}>ยกเลิก</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending}
              onClick={() =>
                run(
                  () => prepareWeeklyDraftAction(week),
                  (d) => {
                    setOpen(false);
                    router.push(`/weekly/${d.week_key}`);
                  },
                )
              }
            >
              สร้าง Draft
            </button>
          </div>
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

export function SnapshotControls({
  snapshot,
  internalNotes,
}: {
  snapshot: WeeklySnapshotRow;
  internalNotes: SnapshotInternalNotesRow | null;
}) {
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
    !draft &&
    snapshot.published_at &&
    new Date(snapshot.updated_at).getTime() > new Date(snapshot.published_at).getTime() + 60_000;

  const open = (next: 'edit' | 'publish') => {
    setHeadline(snapshot.headline);
    setNotes(internalNotes?.notes ?? '');
    setFeatured(snapshot.featured_deliverable_ids ?? []);
    setModal(next);
  };

  return (
    <div className={draft ? 'rounded-[18px] border border-warn-border bg-warn-bg p-5' : 'flex flex-wrap items-center justify-between gap-2'}>
      {draft ? (
        <p className="mb-3 flex items-start gap-2 text-[13.5px] font-medium leading-[1.55] text-warn-ink">
          <FileEdit size={16} strokeWidth={1.65} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            Draft · <span className="font-mono">{snapshot.week_key}</span> — เฉพาะทีมที่มองเห็น (Leadership ยังไม่เห็นจนกว่าจะเผยแพร่)
          </span>
        </p>
      ) : edited ? (
        <p className="caption">แก้ไขหมายเหตุล่าสุดเมื่อ {formatBangkokDateTime(snapshot.updated_at)}</p>
      ) : <span />}

      <div className="flex flex-wrap items-center gap-2">
        {draft ? (
          <>
            <button type="button" className="btn btn-sm btn-pill" onClick={() => open('edit')}>
              แก้ Headline และโน้ต
            </button>
            <button type="button" className="btn btn-sm btn-pill" onClick={() => setMeetingMode(true)}>
              <Presentation size={14} strokeWidth={1.65} aria-hidden />
              Preview Meeting Mode
            </button>
            <button
              type="button"
              className="btn btn-sm btn-pill"
              disabled={pending}
              onClick={() => run(() => prepareWeeklyDraftAction(snapshot.week_key))}
            >
              <RefreshCw size={13} strokeWidth={1.65} aria-hidden />
              {MICROCOPY.refreshDraft}
            </button>
            <button type="button" className="btn btn-primary btn-sm btn-pill ml-auto" onClick={() => open('publish')}>
              <Send size={13} strokeWidth={1.65} aria-hidden />
              {MICROCOPY.publish}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-sm btn-pill" onClick={() => open('edit')}>
            {MICROCOPY.editPublished}
          </button>
        )}
      </div>

      <ActionError message={modal ? '' : error} />

      {modal === 'publish' ? (
        <Modal title={MICROCOPY.publish} onClose={() => setModal(null)}>
          {headlineOk ? (
            <div className="space-y-3.5">
              <p className="text-[14px] leading-[1.65] text-ink-primary">
                ยืนยันเผยแพร่สรุป <span className="font-mono font-semibold">{snapshot.week_key}</span>?
              </p>
              <dl className="grid grid-cols-3 gap-2 rounded-[14px] border border-border-default bg-subtle/60 p-3.5 text-center">
                <div>
                  <dt className="caption">ปิดงาน</dt>
                  <dd className="font-mono text-[18px] font-semibold tabular-nums text-ok-ink">{counts.done}</dd>
                </div>
                <div>
                  <dt className="caption">ยกยอดค้าง (+1W)</dt>
                  <dd className="font-mono text-[18px] font-semibold tabular-nums text-warn-ink">{counts.carry}</dd>
                </div>
                <div>
                  <dt className="caption">ปัญหาเปิดอยู่</dt>
                  <dd className="font-mono text-[18px] font-semibold tabular-nums text-crit-ink">{counts.issues}</dd>
                </div>
              </dl>
              <p className="caption">ไม่รวมงานใน Backlog และ Workstream ที่ Archived · ระบบจะคำนวณใหม่อีกครั้ง ณ เวลาเผยแพร่</p>
            </div>
          ) : (
            <p role="alert" className="rounded-[7px] border border-crit-border bg-crit-bg px-3 py-2 text-[13px] text-crit-ink">
              กรุณาใส่ Headline อย่างน้อย 5 ตัวอักษรก่อนเผยแพร่
            </p>
          )}
          <div className="mt-3"><ActionError message={error} /></div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setModal(null)}>ยกเลิก</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending || !headlineOk}
              onClick={() => run(() => publishWeeklySnapshotAction(snapshot.id), () => setModal(null))}
            >
              ยืนยันเผยแพร่
            </button>
          </div>
        </Modal>
      ) : null}

      {modal === 'edit' ? (
        <Modal title={draft ? 'แก้ Headline และโน้ต' : MICROCOPY.editPublished} onClose={() => setModal(null)}>
          <div className="space-y-4">
            {draft ? null : (
              <p className="rounded-[7px] border border-border-default bg-subtle px-3 py-2 text-[12px] leading-[1.55] text-ink-secondary">
                สถานะยังคง Published และข้อมูลผลงาน/ตัวเลขที่บันทึกไว้จะไม่เปลี่ยนแปลง (ไม่นับค้างรอบซ้ำ)
              </p>
            )}
            <label className="block">
              <span className="label">Weekly Headline (ผู้บริหารเห็น — ห้ามระบุจำนวนเงิน)</span>
              <textarea
                className="input min-h-20"
                maxLength={300}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="label">โน้ตภายในทีม (ผู้บริหารไม่เห็น)</span>
              <textarea
                className="input min-h-24"
                maxLength={8000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            {snapshot.leadership_payload.deliverables.length ? (
              <fieldset className="space-y-1.5">
                <legend className="label">ภาพแนะนำ</legend>
                <div className="divide-y divide-border-subtle rounded-[8px] border border-border-default px-3">
                  {snapshot.leadership_payload.deliverables.map((d) => (
                    <label key={d.id} className="flex cursor-pointer items-center gap-2.5 py-2 text-[13px] leading-[1.5]">
                      <input
                        type="checkbox"
                        className="accent-[var(--accent-primary)]"
                        checked={featured.includes(d.id)}
                        onChange={(e) =>
                          setFeatured(
                            e.target.checked ? [...featured, d.id] : featured.filter((id) => id !== d.id),
                          )
                        }
                      />
                      <span>{d.title}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <ActionError message={error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setModal(null)}>ยกเลิก</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  run(
                    () =>
                      updatePublishedNotesAction({
                        snapshot_id: snapshot.id,
                        headline: headline.trim() || undefined,
                        featured_deliverable_ids: featured,
                        notes,
                      }),
                    () => setModal(null),
                  )
                }
              >
                บันทึก
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
