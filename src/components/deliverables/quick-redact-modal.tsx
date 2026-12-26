'use client';

import { Grid2x2, Square, Undo2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionError } from '@/components/ui/action-error';
import { Modal } from '@/components/ui/modal';
import { createDeliverableAction } from '@/lib/actions/deliverables';
import { MICROCOPY } from '@/lib/domain/glossary';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { DeliverableType, Visibility } from '@/types/database';
import { drawRedacted, renderRedactedWebP, type RedactRect } from './redact-canvas-engine';

const MAX_BYTES = 5 * 1024 * 1024;
const RASTER = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp'];
type Slot = { image: ImageBitmap; rects: RedactRect[]; originalBytes: number };
type SlotKey = 'before' | 'after';

function RedactCanvas({
  slot,
  tool,
  compare,
  onRects,
}: {
  slot: Slot;
  tool: RedactRect['mode'];
  compare: boolean;
  onRects: (r: RedactRect[]) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<RedactRect | null>(null);

  useEffect(() => {
    if (ref.current) drawRedacted(ref.current, slot.image, compare ? [] : draft ? [...slot.rects, draft] : slot.rects);
  }, [slot, draft, compare]);

  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) / box.width) * slot.image.width,
      y: ((e.clientY - box.top) / box.height) * slot.image.height,
    };
  };
  const rectTo = (e: React.PointerEvent): RedactRect => {
    const a = start.current!;
    const b = point(e);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y), mode: tool };
  };

  return (
    <canvas
      ref={ref}
      aria-label="พื้นที่เซ็นเซอร์ภาพ ลากเมาส์เพื่อวาดกรอบ"
      className="w-full cursor-crosshair touch-none rounded-[7px] border border-border-default bg-surface"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = point(e);
      }}
      onPointerMove={(e) => start.current && setDraft(rectTo(e))}
      onPointerUp={(e) => {
        if (!start.current) return;
        const rect = rectTo(e);
        start.current = null;
        setDraft(null);
        if (rect.w > 4 && rect.h > 4) onRects([...slot.rects, rect]);
      }}
    />
  );
}

export function QuickRedactModal({
  workstreams,
  defaultWorkstreamId,
  defaultWeekKey,
  onUploaded,
}: {
  workstreams: Array<{ id: string; name: string }>;
  defaultWorkstreamId?: string;
  defaultWeekKey: string;
  onUploaded?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<DeliverableType>('screenshot');
  const [workstreamId, setWorkstreamId] = useState(defaultWorkstreamId ?? workstreams[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [link, setLink] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [slots, setSlots] = useState<Partial<Record<SlotKey, Slot>>>({});
  const [active, setActive] = useState<SlotKey>('after');
  const [tool, setTool] = useState<RedactRect['mode']>('blur');
  const [compare, setCompare] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');

  const load = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!RASTER.includes(file.type)) return setError('รองรับเฉพาะภาพ PNG, JPEG, WebP (ไม่รองรับ SVG)');
      const image = await createImageBitmap(file);
      setError('');
      setSlots((s) => ({ ...s, [active]: { image, rects: [], originalBytes: file.size } }));
    },
    [active],
  );

  const setRects = (key: SlotKey, rects: RedactRect[]) => setSlots((s) => ({ ...s, [key]: { ...s[key]!, rects } }));
  const undo = useCallback(
    () => setSlots((s) => (s[active] ? { ...s, [active]: { ...s[active]!, rects: s[active]!.rects.slice(0, -1) } } : s)),
    [active],
  );

  useEffect(() => {
    if (!open || type === 'link') return;
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? [])[0];
      if (file) void load(file);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') undo();
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, type, load, undo]);

  function reset() {
    setOpen(false);
    setSlots({});
    setTitle('');
    setCaption('');
    setLink('');
    setError('');
    setSaved('');
  }

  async function save() {
    setError('');
    setSaved('');
    const need: SlotKey[] = type === 'link' ? [] : type === 'before_after' ? ['before', 'after'] : ['after'];
    if (need.some((k) => !slots[k])) return setError('กรุณาใส่ภาพให้ครบ');
    if (!title.trim()) return setError('กรุณาระบุชื่อชิ้นงาน');
    setBusy(true);
    const storage = createBrowserSupabaseClient().storage.from('deliverables');
    const uploaded: string[] = [];
    let before = 0;
    let after = 0;
    try {
      const paths: Partial<Record<SlotKey, string>> = {};
      for (const key of need) {
        const slot = slots[key]!;
        const { blob } = await renderRedactedWebP(slot.image, slot.rects);
        if (blob.size > MAX_BYTES) throw new Error('ภาพหลังบีบอัดยังใหญ่กว่า 5 MB');
        const path = `${workstreamId}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`;
        const { error: uploadError } = await storage.upload(path, blob, { contentType: blob.type });
        if (uploadError) throw new Error('อัปโหลดภาพไม่สำเร็จ');
        uploaded.push(path);
        paths[key] = path;
        before += slot.originalBytes;
        after += blob.size;
      }
      const result = await createDeliverableAction({
        workstream_id: workstreamId,
        title,
        caption,
        deliverable_type: type,
        image_path: paths.after ?? null,
        before_image_path: paths.before ?? null,
        external_url: link.trim() || null,
        week_key: defaultWeekKey,
        visibility,
      });
      if (!result.ok) throw new Error(result.error);
      reset();
      onUploaded?.();
      if (before) setSaved(`บีบอัดจาก ${Math.round(before / 1024)} KB เหลือ ${Math.round(after / 1024)} KB`);
    } catch (e) {
      if (uploaded.length) await storage.remove(uploaded);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const slot = slots[active];

  return (
    <>
      <button type="button" className="btn btn-primary btn-sm btn-pill" onClick={() => setOpen(true)}>
        <Upload size={14} strokeWidth={1.65} aria-hidden />
        อัปโหลดภาพชิ้นงาน
      </button>
      {saved ? <span role="status" className="caption">{saved}</span> : null}
      {open ? (
        <Modal title="อัปโหลดภาพชิ้นงาน" onClose={reset} wide>
          <p className="mb-4 rounded-[14px] border border-accent-border bg-accent-tint px-4 py-2.5 text-[12.5px] leading-[1.55] text-accent">
            {MICROCOPY.redactNotice}
          </p>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="label">ประเภท</span>
              <select className="input" value={type} onChange={(e) => { setType(e.target.value as DeliverableType); setActive('after'); }}>
                <option value="screenshot">ภาพหน้าจอ</option>
                <option value="before_after">Before / After</option>
                <option value="link">ลิงก์ภายนอก</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Workstream</span>
              <select className="input" value={workstreamId} onChange={(e) => setWorkstreamId(e.target.value)}>
                {workstreams.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">ชื่อชิ้นงาน</span>
              <input className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="block">
              <span className="label">การมองเห็น</span>
              <select className="input" value={visibility} onChange={(e) => setVisibility(e.target.value as Visibility)}>
                <option value="leadership_visible">{MICROCOPY.leadership}</option>
                <option value="team_internal">{MICROCOPY.internal}</option>
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="label">คำอธิบาย</span>
              <input className="input" value={caption} maxLength={1000} onChange={(e) => setCaption(e.target.value)} />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">{type === 'link' ? 'ลิงก์ (https://)' : 'ลิงก์ประกอบ (ไม่บังคับ)'}</span>
              <input className="input" type="url" value={link} onChange={(e) => setLink(e.target.value)} />
            </label>
          </div>

          {type !== 'link' ? (
            <div
              className="mt-4 space-y-3 rounded-[16px] border border-dashed border-border-strong bg-row-hover/65 p-4"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void load(e.dataTransfer.files[0]);
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                {type === 'before_after' ? (
                  <div className="segmented">
                    {(['before', 'after'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className="segmented-item"
                        onClick={() => setActive(k)}
                        aria-pressed={active === k}
                      >
                        {k === 'before' ? 'Before' : 'After'}
                        {slots[k] ? ' (มีภาพ)' : ''}
                      </button>
                    ))}
                  </div>
                ) : null}
                <input
                  type="file"
                  accept={RASTER.join(',')}
                  aria-label="เลือกไฟล์ภาพ"
                  className="text-[12px] text-ink-secondary file:mr-2.5 file:cursor-pointer file:rounded-full file:border file:border-border-default file:bg-surface file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-ink-primary hover:file:bg-subtle"
                  onChange={(e) => {
                    void load(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <span className="caption">หรือลากไฟล์มาวาง / กด Ctrl+V</span>
              </div>

              {slot ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="segmented">
                      <button type="button" className="segmented-item" aria-pressed={tool === 'blur'} onClick={() => setTool('blur')}>
                        <Grid2x2 size={14} strokeWidth={1.6} aria-hidden />
                        เบลอบางส่วน
                      </button>
                      <button type="button" className="segmented-item" aria-pressed={tool === 'solid'} onClick={() => setTool('solid')}>
                        <Square size={14} strokeWidth={1.6} aria-hidden />
                        ปิดทึบ
                      </button>
                    </div>
                    <button type="button" className="btn btn-sm" onClick={undo} disabled={!slot.rects.length}>
                      <Undo2 size={13} strokeWidth={1.6} aria-hidden />
                      ย้อนกลับ
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => setRects(active, [])} disabled={!slot.rects.length}>
                      ล้างกรอบ
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm ml-auto"
                      onPointerDown={() => setCompare(true)}
                      onPointerUp={() => setCompare(false)}
                      onPointerLeave={() => setCompare(false)}
                    >
                      เทียบก่อนเบลอ (กดค้าง)
                    </button>
                  </div>
                  <RedactCanvas key={active} slot={slot} tool={tool} compare={compare} onRects={(r) => setRects(active, r)} />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3"><ActionError message={error} /></div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn" onClick={reset}>ยกเลิก</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
              {type === 'link' ? 'บันทึกลิงก์' : 'บันทึกภาพที่เซ็นเซอร์แล้ว'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
