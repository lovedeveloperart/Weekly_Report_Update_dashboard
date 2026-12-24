'use client';

/* eslint-disable @next/next/no-img-element */
import { ArrowUpRight } from 'lucide-react';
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
        className="relative cursor-ew-resize touch-none select-none overflow-hidden rounded-[8px] border border-border-default"
      >
        <img src={afterUrl} alt={`After: ${title}`} draggable={false} className="block w-full" />
        <img src={beforeUrl} alt={`Before: ${title}`} draggable={false} className="absolute inset-0 h-full w-full object-cover object-left" style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }} />
        <span className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${value}%` }} />
        <span className="absolute left-2 top-2 rounded-[4px] bg-surface px-1.5 font-mono text-[11px]">BEFORE</span>
        <span className="absolute right-2 top-2 rounded-[4px] bg-surface px-1.5 font-mono text-[11px]">AFTER</span>
      </div>
      {caption || externalUrl ? (
        <figcaption className="caption mt-2 flex flex-wrap justify-between gap-2">
          <span>{caption}</span>
          {externalUrl ? (
            <a className="link inline-flex items-center gap-1" href={externalUrl} target="_blank" rel="noreferrer">
              เปิดลิงก์ <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden />
            </a>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
