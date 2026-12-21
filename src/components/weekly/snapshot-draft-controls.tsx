'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FileEdit, Pencil, Presentation, RefreshCw, Send } from 'lucide-react';
import { prepareWeeklyDraftAction, publishWeeklySnapshotAction, updatePublishedNotesAction } from '@/lib/actions/snapshots';
import { MICROCOPY, publishConfirmBody, publishConfirmTitle } from '@/lib/domain/glossary';
import { formatDateTime } from '@/lib/domain/datetime';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { ErrorBanner, Field, textareaClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';

export interface ControlsSnapshot {
  id: string;
  week_key: string;
  status: 'draft' | 'published';
  headline: string;
  featured_deliverable_ids: string[];
  published_at: string | null;
  updated_at: string;
  internal_notes: string | null;
}

/**
 * Snapshot lifecycle for admin/editor outside Meeting Mode (§5.1D): prepare a draft for the current or
 * previous unpublished week, edit headline / featured picks / internal notes, refresh, publish with a
 * count preview, and post-publish editorial notes.
 */
export function SnapshotDraftControls({
  mode,
  snapshot,
  selectableWeeks,
  featuredChoices,
  counts,
}: {
  mode: 'live' | 'draft' | 'published';
  snapshot: ControlsSnapshot | null;
  selectableWeeks: string[];
  featuredChoices: { id: string; title: string; workstream_name: string }[];
  counts: { done: number; carry: number; issues: number };
}) {
  const router = useRouter();
  const { meetingMode, setMeetingMode } = useMeetingMode();
  const [picking, setPicking] = useState(false);
  const [week, setWeek] = useState(selectableWeeks[0] ?? '');
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (meetingMode) return null;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error ?? 'ดำเนินการไม่สำเร็จ');
      after?.();
    });

  const prepare = (weekKey: string) =>
    run(
      () => prepareWeeklyDraftAction({ week_key: weekKey }),
      () => {
        setPicking(false);
        router.push(`/weekly/${weekKey}`);
        router.refresh();
      },
    );

  return (
    <div className="flex flex-col gap-2">
      {mode === 'live' ? (
        <div className="flex flex-wrap items-center gap-2">
          {selectableWeeks.length ? (
            <Button variant="primary" onClick={() => setPicking(true)}>
              <FileEdit size={15} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.prepareDraft}
            </Button>
          ) : (
            <p className="text-[12.5px] text-ink-tertiary">สัปดาห์นี้และสัปดาห์ก่อนเผยแพร่แล้ว</p>
          )}
        </div>
      ) : null}

      {mode === 'draft' && snapshot ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-warn-border bg-warn-bg px-4 py-2.5">
          <p className="flex items-center gap-2 text-[13px] leading-[1.5] text-warn-ink">
            <FileEdit size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>
              Draft · <span className="font-mono tabular-nums">{snapshot.week_key}</span> — เฉพาะทีมที่มองเห็น (Leadership ยังไม่เห็นจนกว่าจะเผยแพร่)
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditing(true)}>
              <Pencil size={14} strokeWidth={1.5} aria-hidden="true" /> Headline / ภาพแนะนำ / โน้ต
            </Button>
            <Button size="sm" onClick={() => setMeetingMode(true)}>
              <Presentation size={14} strokeWidth={1.5} aria-hidden="true" /> Preview Meeting Mode
            </Button>
            <Button size="sm" disabled={pending} onClick={() => run(() => prepareWeeklyDraftAction({ week_key: snapshot.week_key }), () => router.refresh())}>
              <RefreshCw size={14} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.refreshDraft}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={pending}
              onClick={() => {
                if (snapshot.headline.trim().length < 5) {
                  setError('กรุณาเขียน Weekly Headline อย่างน้อย 5 ตัวอักษรก่อนเผยแพร่');
                  setEditing(true);
                  return;
                }
                setConfirming(true);
              }}
            >
              <Send size={14} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.publishWeek}
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'published' && snapshot ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] leading-[1.45] text-ink-tertiary">
          <span>
            เผยแพร่เมื่อ {snapshot.published_at ? formatDateTime(snapshot.published_at) : '—'}
            {snapshot.published_at && new Date(snapshot.updated_at).getTime() > new Date(snapshot.published_at).getTime() + 60_000
              ? ` · แก้ไขหมายเหตุล่าสุดเมื่อ ${formatDateTime(snapshot.updated_at)}`
              : ''}
          </span>
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            <Pencil size={14} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.editPublishedNotes}
          </Button>
        </div>
      ) : null}

      {error && !editing ? <ErrorBanner>{error}</ErrorBanner> : null}

      {picking ? (
        <Modal
          title={MICROCOPY.prepareDraft}
          onClose={() => setPicking(false)}
          footer={
            <>
              <Button onClick={() => setPicking(false)}>ยกเลิก</Button>
              <Button variant="primary" disabled={pending || !week} onClick={() => prepare(week)}>
                เตรียม Draft
              </Button>
            </>
          }
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] leading-[1.55] text-ink-secondary">เลือกสัปดาห์ที่ต้องการสรุป</legend>
            {selectableWeeks.map((w, i) => (
              <label key={w} className="flex items-center gap-2 text-[13.5px] leading-[1.5]">
                <input type="radio" name="draft-week" checked={week === w} onChange={() => setWeek(w)} className="accent-[var(--accent-primary)]" />
                {i === 0 ? 'สัปดาห์นี้' : 'สัปดาห์ก่อนที่ยังไม่ได้ปิดรอบ'} <span className="font-mono tabular-nums">{w}</span>
              </label>
            ))}
          </fieldset>
          {error ? <div className="mt-3"><ErrorBanner>{error}</ErrorBanner></div> : null}
        </Modal>
      ) : null}

      {confirming && snapshot ? (
        <Modal
          title={publishConfirmTitle(snapshot.week_key)}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <Button onClick={() => setConfirming(false)}>ยกเลิก</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  run(
                    () => publishWeeklySnapshotAction({ snapshot_id: snapshot.id }),
                    () => {
                      setConfirming(false);
                      router.refresh();
                    },
                  )
                }
              >
                {MICROCOPY.publishWeek}
              </Button>
            </>
          }
        >
          <p className="text-[13.5px] leading-[1.65] text-ink-secondary tabular-nums">{publishConfirmBody(counts.done, counts.carry, counts.issues)}</p>
          <p className="mt-2 text-[12px] leading-[1.5] text-ink-tertiary">
            ตัวเลขจาก Draft ล่าสุด (ไม่รวมงานใน Backlog และ Workstream ที่ Archived) — ระบบจะดึงข้อมูลล่าสุดอีกครั้งตอนเผยแพร่
          </p>
          {error ? <div className="mt-3"><ErrorBanner>{error}</ErrorBanner></div> : null}
        </Modal>
      ) : null}

      {editing && snapshot ? (
        <EditorialNotesModal
          snapshot={snapshot}
          choices={featuredChoices}
          initialError={error}
          onClose={() => {
            setEditing(false);
            setError(null);
          }}
          onSaved={() => {
            setEditing(false);
            setError(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function EditorialNotesModal({
  snapshot,
  choices,
  initialError,
  onClose,
  onSaved,
}: {
  snapshot: ControlsSnapshot;
  choices: { id: string; title: string; workstream_name: string }[];
  initialError: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [headline, setHeadline] = useState(snapshot.headline);
  const [featured, setFeatured] = useState<string[]>(snapshot.featured_deliverable_ids);
  const [notes, setNotes] = useState(snapshot.internal_notes ?? '');
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    const res = await updatePublishedNotesAction({
      snapshot_id: snapshot.id,
      headline: headline.trim().length ? headline.trim() : undefined,
      featured_deliverable_ids: featured.filter((id) => choices.some((c) => c.id === id)),
      internal_notes: notes,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title={snapshot.status === 'published' ? MICROCOPY.editPublishedNotes : `Draft ${snapshot.week_key}`}
      onClose={onClose}
      width="max-w-[680px]"
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            บันทึก
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {snapshot.status === 'published' ? (
          <p className="rounded-[6px] border border-border-default bg-subtle px-3 py-2 text-[12.5px] leading-[1.55] text-ink-secondary">
            สถานะยังคง Published และข้อมูลผลงาน/ตัวเลขที่บันทึกไว้จะไม่เปลี่ยนแปลง (ไม่นับค้างรอบซ้ำ)
          </p>
        ) : null}
        <Field label="Weekly Headline" htmlFor="ed-headline" hint="สรุปสาระสำคัญ 1–2 ประโยค (อย่างน้อย 5 ตัวอักษร) — ผู้บริหารจะเห็นข้อความนี้ก่อน">
          <textarea id="ed-headline" rows={3} maxLength={280} className={textareaClass} value={headline} onChange={(e) => setHeadline(e.target.value)} />
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-[12.5px] font-medium leading-[1.45] text-ink-secondary">ภาพแนะนำ (Featured) — เฉพาะชิ้นงานที่ผู้บริหารเห็นได้ของรอบนี้</legend>
          {choices.length === 0 ? <p className="text-[12.5px] text-ink-tertiary">ยังไม่มีชิ้นงานในรอบนี้</p> : null}
          {choices.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-[13px] leading-[1.45]">
              <input
                type="checkbox"
                checked={featured.includes(c.id)}
                onChange={(e) => setFeatured((f) => (e.target.checked ? [...f, c.id] : f.filter((x) => x !== c.id)))}
                className="accent-[var(--accent-primary)]"
              />
              {c.title} <span className="text-ink-tertiary">· {c.workstream_name}</span>
            </label>
          ))}
        </fieldset>
        <Field label="โน้ตภายในทีม (ไม่แสดงให้ Viewer, Meeting Mode และ PDF)" htmlFor="ed-notes">
          <textarea id="ed-notes" rows={4} className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
