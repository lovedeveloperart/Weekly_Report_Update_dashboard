'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Grid2x2, RotateCcw, ShieldCheck, Square, Undo2, Upload } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { createDeliverableAction } from '@/lib/actions/deliverables';
import { MICROCOPY } from '@/lib/domain/glossary';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { ErrorBanner, Field, Segmented, inputClass, textareaClass } from '@/components/ui/field';
import { cx } from '@/components/ui/tone';
import {
  SOLID_COLORS,
  computeScaledDimensions,
  drawRedacted,
  formatBytes,
  isAcceptedImageType,
  renderRedactedWebP,
  type RedactRect,
} from './redact-canvas-engine';

type Mode = 'screenshot' | 'before_after' | 'link';
type SlotKey = 'after' | 'before';
interface Slot {
  image: HTMLImageElement;
  originalBytes: number;
  rects: RedactRect[];
  estimate: number | null;
}

const STAGE_MAX_W = 760;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable image'));
    };
    img.src = url;
  });
}

/**
 * Quick Blur / Redact studio (§5.4A). Every image is redacted and re-encoded in the browser; only the
 * flattened WebP is uploaded to the private bucket at `{workstream_id}/{uuid}.webp`.
 */
export function QuickRedactModal({
  workstreams,
  defaultWorkstreamId,
  defaultWeekKey,
  weekOptions,
  onClose,
  onUploaded,
}: {
  workstreams: { id: string; name: string }[];
  defaultWorkstreamId?: string;
  defaultWeekKey: string;
  weekOptions: string[];
  onClose: () => void;
  onUploaded: (id: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('screenshot');
  const [active, setActive] = useState<SlotKey>('after');
  const [slots, setSlots] = useState<Partial<Record<SlotKey, Slot>>>({});
  const [tool, setTool] = useState<'blur' | 'solid'>('blur');
  const [solidColor, setSolidColor] = useState<(typeof SOLID_COLORS)[number]>(SOLID_COLORS[0]);
  const [selected, setSelected] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const [draft, setDraft] = useState<RedactRect | null>(null);
  const [workstreamId, setWorkstreamId] = useState(defaultWorkstreamId ?? workstreams[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [weekKey, setWeekKey] = useState(defaultWeekKey);
  const [externalUrl, setExternalUrl] = useState('');
  const [visibility, setVisibility] = useState<'leadership_visible' | 'team_internal'>('leadership_visible');
  const [featured, setFeatured] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);

  const slot = slots[active];
  const slotKeys: SlotKey[] = mode === 'before_after' ? ['before', 'after'] : ['after'];

  const intake = useCallback(
    async (file: File | Blob | null) => {
      if (!file) return;
      if (!isAcceptedImageType(file.type)) {
        setError('รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP (ไม่รับ SVG)');
        return;
      }
      try {
        const image = await loadImage(file);
        setError(null);
        setSelected(null);
        setSlots((s) => ({ ...s, [active]: { image, originalBytes: file.size, rects: [], estimate: null } }));
      } catch {
        setError('เปิดไฟล์ภาพนี้ไม่ได้');
      }
    },
    [active],
  );

  // Ctrl+V straight from Snipping Tool while the modal is open.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (item) {
        e.preventDefault();
        void intake(item.getAsFile());
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [intake]);

  const updateRects = useCallback(
    (fn: (r: RedactRect[]) => RedactRect[]) =>
      setSlots((s) => {
        const cur = s[active];
        return cur ? { ...s, [active]: { ...cur, rects: fn(cur.rects), estimate: null } } : s;
      }),
    [active],
  );

  // Undo / delete shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        updateRects((r) => r.slice(0, -1));
        setSelected(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        updateRects((r) => r.filter((_, i) => i !== selected));
        setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, updateRects]);

  // Redraw the preview stage (redactions applied unless "hold to compare" is pressed).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !slot) return;
    const { naturalWidth: w, naturalHeight: h } = slot.image;
    const { width, height } = computeScaledDimensions(w, h, STAGE_MAX_W);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const rects = peek ? [] : [...slot.rects, ...(draft ? [draft] : [])];
    drawRedacted(ctx, slot.image, w, width, height, rects);
    const scale = width / w;
    slot.rects.forEach((r, i) => {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = i === selected ? 2 : 1;
      ctx.strokeStyle = '#1E3A5F';
      ctx.strokeRect(r.x * scale + 0.5, r.y * scale + 0.5, r.w * scale, r.h * scale);
      ctx.restore();
    });
  }, [slot, draft, peek, selected]);

  // Size estimate of the real export (debounced).
  useEffect(() => {
    if (!slot || slot.estimate !== null) return;
    const t = setTimeout(async () => {
      try {
        const out = await renderRedactedWebP(slot.image, slot.rects);
        setSlots((s) => (s[active] === slot ? { ...s, [active]: { ...slot, estimate: out.blob.size } } : s));
      } catch {
        /* estimate is informational only */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [slot, active]);

  function toImageCoords(e: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const ratio = slot!.image.naturalWidth / rect.width;
    return { x: (e.clientX - rect.left) * ratio, y: (e.clientY - rect.top) * ratio };
  }

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!slot) return;
    const p = toImageCoords(e);
    const hit = slot.rects.findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
    if (hit >= 0) return setSelected(hit);
    setSelected(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    origin.current = p;
  }
  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!origin.current || !slot) return;
    const p = toImageCoords(e);
    const o = origin.current;
    setDraft({
      x: Math.min(o.x, p.x),
      y: Math.min(o.y, p.y),
      w: Math.abs(p.x - o.x),
      h: Math.abs(p.y - o.y),
      kind: tool,
      color: tool === 'solid' ? solidColor : undefined,
    });
  }
  function onPointerUp() {
    origin.current = null;
    if (draft && draft.w > 4 && draft.h > 4) updateRects((r) => [...r, draft]);
    setDraft(null);
  }

  async function submit() {
    setError(null);
    if (!workstreamId) return setError('กรุณาเลือก Workstream');
    if (!title.trim()) return setError('กรุณาตั้งชื่อชิ้นงาน');
    if (mode === 'link' && !/^https?:\/\//i.test(externalUrl.trim())) return setError('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    if (mode !== 'link' && slotKeys.some((k) => !slots[k])) {
      return setError(mode === 'before_after' ? 'กรุณาใส่ภาพทั้ง Before และ After' : 'กรุณาวางหรือเลือกภาพก่อน');
    }

    setBusy(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const uploaded: Partial<Record<SlotKey, string>> = {};
      if (mode !== 'link') {
        for (const key of slotKeys) {
          const s = slots[key]!;
          const out = await renderRedactedWebP(s.image, s.rects);
          const path = `${workstreamId}/${crypto.randomUUID()}.${out.mime === 'image/webp' ? 'webp' : 'png'}`;
          const { error: upErr } = await supabase.storage.from('deliverables').upload(path, out.blob, { contentType: out.mime, upsert: false });
          if (upErr) throw new Error('upload');
          uploaded[key] = path;
        }
      }
      const res = await createDeliverableAction({
        workstream_id: workstreamId,
        title: title.trim(),
        caption: caption.trim(),
        deliverable_type: mode,
        image_path: uploaded.after ?? null,
        before_image_path: uploaded.before ?? null,
        external_url: mode === 'link' ? externalUrl.trim() : null,
        week_key: weekKey,
        is_featured: featured,
        visibility,
      });
      if (!res.ok) {
        // Do not leave orphaned objects behind if the row could not be created.
        const paths = Object.values(uploaded).filter(Boolean) as string[];
        if (paths.length) await supabase.storage.from('deliverables').remove(paths);
        setError(res.error);
        return;
      }
      onUploaded(res.data.id);
    } catch {
      setError('อัปโหลดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setBusy(false);
    }
  }

  const savings = slot?.estimate != null && slot.originalBytes > 0 ? Math.round((1 - slot.estimate / slot.originalBytes) * 100) : null;

  return (
    <Modal
      title="อัปโหลดภาพผลงาน & เบลอข้อมูลสำคัญ (Quick Redact)"
      onClose={onClose}
      width="max-w-[1120px]"
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={submit} disabled={busy}>
            <Upload size={15} strokeWidth={1.5} aria-hidden="true" />
            {mode === 'link' ? 'บันทึกลิงก์' : MICROCOPY.saveRedacted}
          </Button>
        </>
      }
    >
      <div className="mb-4">
        <Segmented<Mode>
          label="ประเภทชิ้นงาน"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setActive('after');
            setSelected(null);
          }}
          options={[
            { value: 'screenshot', label: 'Screenshot เดี่ยว' },
            { value: 'before_after', label: 'Before / After (2 ภาพ)' },
            { value: 'link', label: 'ลิงก์ภายนอก' },
          ]}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <div className="flex min-w-0 flex-col gap-3">
          {mode === 'link' ? (
            <Field label="ลิงก์ Power BI / SharePoint / OneDrive" htmlFor="qr-link" hint="ระบบเก็บเฉพาะลิงก์ ไม่ดึงข้อมูลจากรายงาน">
              <input id="qr-link" className={inputClass} placeholder="https://" value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} />
            </Field>
          ) : (
            <>
              {mode === 'before_after' ? (
                <div className="flex gap-2">
                  {(['before', 'after'] as SlotKey[]).map((k, i) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setActive(k);
                        setSelected(null);
                      }}
                      className={cx(
                        'rounded-[6px] border px-2.5 py-1 text-[12.5px] leading-[1.45]',
                        active === k ? 'border-accent bg-accent-tint font-medium text-accent' : 'border-border-default text-ink-secondary',
                      )}
                    >
                      {i + 1}. {k === 'before' ? 'ภาพก่อนแก้ (Before)' : 'ภาพหลังแก้ (After)'} · {slots[k] ? 'พร้อม' : 'รอวางภาพ'}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Segmented<'blur' | 'solid'>
                  label="เครื่องมือ"
                  value={tool}
                  onChange={setTool}
                  options={[
                    { value: 'blur', label: MICROCOPY.blurRegion },
                    { value: 'solid', label: MICROCOPY.solidMask },
                  ]}
                />
                {tool === 'solid'
                  ? SOLID_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`สีปิดทึบ ${c}`}
                        aria-pressed={solidColor === c}
                        onClick={() => setSolidColor(c)}
                        className={cx('size-6 rounded-[4px] border', solidColor === c ? 'ring-2 ring-accent ring-offset-1' : 'border-border-strong')}
                        style={{ background: c }}
                      />
                    ))
                  : null}
                <span className="mx-1 text-ink-muted" aria-hidden="true">
                  {tool === 'blur' ? <Grid2x2 size={15} strokeWidth={1.5} /> : <Square size={15} strokeWidth={1.5} />}
                </span>
                <Button size="sm" variant="ghost" onClick={() => updateRects((r) => r.slice(0, -1))} disabled={!slot?.rects.length}>
                  <Undo2 size={14} strokeWidth={1.5} aria-hidden="true" /> Undo
                </Button>
                <Button size="sm" variant="ghost" onClick={() => updateRects(() => [])} disabled={!slot?.rects.length}>
                  <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.clearBoxes}
                </Button>
                <Button
                  size="sm"
                  className="ml-auto"
                  disabled={!slot}
                  onPointerDown={() => setPeek(true)}
                  onPointerUp={() => setPeek(false)}
                  onPointerLeave={() => setPeek(false)}
                >
                  กดค้าง: เทียบก่อนเบลอ
                </Button>
              </div>

              <div
                className="grid min-h-[320px] place-items-center rounded-[8px] border border-dashed border-border-strong bg-subtle p-2"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void intake(e.dataTransfer.files?.[0] ?? null);
                }}
              >
                {slot ? (
                  <canvas
                    ref={canvasRef}
                    aria-label="พื้นที่ลากกรอบเบลอ"
                    className="max-w-full cursor-crosshair touch-none"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-center">
                    <p className="text-[13.5px] font-medium leading-[1.45] text-ink-primary">
                      ลากไฟล์มาวาง · กด Ctrl+V จาก Snipping Tool · หรือ
                    </p>
                    <Button size="sm" onClick={() => fileRef.current?.click()}>
                      เลือกไฟล์ภาพ
                    </Button>
                  </div>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void intake(e.target.files?.[0] ?? null)}
              />
              {slot ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-[1.45] text-ink-tertiary">
                  <span>ลากเพื่อวาดกรอบ · คลิกกรอบแล้วกด Delete เพื่อลบ · Ctrl+Z เพื่อย้อน</span>
                  <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
                    เปลี่ยนภาพ
                  </Button>
                </div>
              ) : null}
              <p className="flex items-start gap-1.5 text-[12px] leading-[1.5] text-ink-secondary">
                <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0 text-ok-ink" />
                <span>
                  {MICROCOPY.redactNotice}
                  {slot ? (
                    <span className="block font-mono tabular-nums text-ink-tertiary">
                      WebP (max 1920px): ต้นฉบับ {formatBytes(slot.originalBytes)} →{' '}
                      {slot.estimate != null ? `~${formatBytes(slot.estimate)}${savings !== null ? ` (${savings > 0 ? '-' : '+'}${Math.abs(savings)}%)` : ''}` : 'กำลังคำนวณ…'}
                    </span>
                  ) : null}
                </span>
              </p>
            </>
          )}
          {error ? <ErrorBanner>{error}</ErrorBanner> : null}
        </div>

        <aside className="flex flex-col gap-3.5 lg:border-l lg:border-border-subtle lg:pl-5">
          <p className="eyebrow-en">Metadata</p>
          <Field label="Workstream" htmlFor="qr-ws">
            <select id="qr-ws" className={inputClass} value={workstreamId} onChange={(e) => setWorkstreamId(e.target.value)}>
              {workstreams.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ชื่อชิ้นงาน (Title)" htmlFor="qr-title">
            <input id="qr-title" className={inputClass} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="คำอธิบายสั้น (Caption)" htmlFor="qr-caption">
            <textarea id="qr-caption" rows={3} className={textareaClass} value={caption} maxLength={600} onChange={(e) => setCaption(e.target.value)} />
          </Field>
          <Field label="สัปดาห์ (Week Key)" htmlFor="qr-week">
            <select id="qr-week" className={cx(inputClass, 'font-mono tabular-nums')} value={weekKey} onChange={(e) => setWeekKey(e.target.value)}>
              {weekOptions.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-[12.5px] font-medium leading-[1.45] text-ink-secondary">การมองเห็น</legend>
            {(
              [
                ['leadership_visible', 'Leadership · ผู้บริหารเห็นได้'],
                ['team_internal', 'Team Internal · ภายในทีม'],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="flex items-center gap-2 text-[13px] leading-[1.45] text-ink-primary">
                <input type="radio" name="qr-visibility" checked={visibility === v} onChange={() => setVisibility(v)} className="accent-[var(--accent-primary)]" />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2 text-[13px] leading-[1.45] text-ink-primary">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-[var(--accent-primary)]" />
            แนะนำบนหน้าสรุป (Featured)
          </label>
        </aside>
      </div>
    </Modal>
  );
}
