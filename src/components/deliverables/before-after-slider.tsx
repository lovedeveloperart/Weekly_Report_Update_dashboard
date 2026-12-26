'use client';

/* eslint-disable @next/next/no-img-element */
import { ArrowUpRight, MoveHorizontal } from 'lucide-react';
import { useState } from 'react';

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  title,
  caption,
  externalUrl,
}: {
  beforeUrl: string;
  afterUrl: string;
  title: string;
  caption?: string;
  externalUrl?: string | null;
}) {
  const [value, setValue] = useState(50);
  const clamp = (n: number) => setValue(Math.min(100, Math.max(0, n)));

  function onKey(e: React.KeyboardEvent) {
    const next = { ArrowRight: value + 5, ArrowLeft: value - 5, Home: 0, End: 100 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    clamp(next);
  }

  function onPointer(e: React.PointerEvent<HTMLDivElement>) {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width) clamp(Math.round(((e.clientX - box.left) / box.width) * 100));
  }

  return (
    <figure>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`เปรียบเทียบ Before / After: ${title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        onKeyDown={onKey}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        className="group relative cursor-ew-resize touch-none select-none overflow-hidden rounded-[8px] border border-border-default bg-subtle"
      >
        <img src={afterUrl} alt={`After: ${title}`} draggable={false} className="block w-full" />
        <img
          src={beforeUrl}
          alt={`Before: ${title}`}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-left"
          style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}
        />
        <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${value}%` }}>
          <span
            aria-hidden
            className="absolute left-1/2 top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border-strong bg-surface text-accent shadow-[var(--shadow-popover)] transition-transform duration-[150ms] ease-[var(--ease-settle)] group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none"
          >
            <MoveHorizontal size={15} strokeWidth={1.7} />
          </span>
        </span>
        <span className="absolute left-2.5 top-2.5 rounded-[5px] border border-border-default bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink-primary">
          BEFORE
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-[5px] border border-border-default bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink-primary">
          AFTER
        </span>
      </div>
      {caption || externalUrl ? (
        <figcaption className="caption mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span>{caption}</span>
          {externalUrl ? (
            <a className="link inline-flex items-center gap-1" href={externalUrl} target="_blank" rel="noreferrer">
              เปิดลิงก์ <ArrowUpRight size={14} strokeWidth={1.6} aria-hidden />
            </a>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
