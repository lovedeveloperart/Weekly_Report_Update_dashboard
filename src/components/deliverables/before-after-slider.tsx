'use client';

import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ArrowUpRight, MoveHorizontal } from 'lucide-react';

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * Drag / keyboard comparison of two images (§5.4B). Accepts URLs or ready-made image nodes, so the
 * gallery can pass self-refreshing signed images.
 */
export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  before,
  after,
  title,
  caption,
  externalUrl,
  onClose,
}: {
  beforeUrl?: string;
  afterUrl?: string;
  before?: ReactNode;
  after?: ReactNode;
  title: string;
  caption?: string | null;
  externalUrl?: string | null;
  onClose?: () => void;
}) {
  const [percent, setPercent] = useState(50);
  const frame = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const fromPointer = useCallback((clientX: number) => {
    const rect = frame.current?.getBoundingClientRect();
    if (rect && rect.width > 0) setPercent(clamp(Math.round(((clientX - rect.left) / rect.width) * 100)));
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    const next: Record<string, number> = { ArrowRight: percent + 5, ArrowLeft: percent - 5, Home: 0, End: 100 };
    if (e.key in next) {
      e.preventDefault();
      setPercent(clamp(next[e.key]));
    } else if (e.key === 'Escape') onClose?.();
  }

  const img = (url: string | undefined, node: ReactNode, label: string) =>
    node ??
    // eslint-disable-next-line @next/next/no-img-element
    (url ? <img src={url} alt={`${title} (${label})`} className="block h-auto w-full select-none" draggable={false} /> : null);

  return (
    <figure className="flex flex-col gap-3">
      <div
        ref={frame}
        className="relative overflow-hidden rounded-[8px] border border-border-default bg-subtle select-none"
        onPointerDown={(e: PointerEvent) => {
          dragging.current = true;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
      >
        <div className="[&_img]:block [&_img]:w-full">{img(afterUrl, after, 'After')}</div>
        <div className="absolute inset-0 overflow-hidden [&_img]:block [&_img]:w-full" style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}>
          {img(beforeUrl, before, 'Before')}
        </div>
        <span className="pointer-events-none absolute left-3 top-3 rounded-[4px] bg-[rgba(23,23,23,0.75)] px-1.5 py-0.5 font-mono text-[11px] uppercase text-white">
          Before
        </span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-[4px] bg-[rgba(23,23,23,0.75)] px-1.5 py-0.5 font-mono text-[11px] uppercase text-white">
          After
        </span>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(23,23,23,0.25)]" style={{ left: `calc(${percent}% - 1px)` }} />
        <div
          role="slider"
          tabIndex={0}
          aria-label="เปรียบเทียบภาพก่อนและหลัง"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          onKeyDown={onKeyDown}
          className="absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize place-items-center rounded-full bg-accent text-white"
          style={{ left: `${percent}%` }}
        >
          <MoveHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
        </div>
      </div>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] leading-[1.6] text-ink-secondary">
        <span className="max-w-[68ch]">{caption ? `คำอธิบาย: ${caption}` : null}</span>
        <span className="flex items-center gap-3 text-[12px] text-ink-tertiary">
          ลากเส้นแบ่งซ้าย-ขวา หรือกดปุ่ม ← / → เพื่อเปรียบเทียบ
          {externalUrl ? (
            <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              เปิดลิงก์ <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </a>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}
