'use client';

import { ArrowLeft, Eye, EyeOff, Printer } from 'lucide-react';
import Link from 'next/link';
import type { ViewMode } from '@/types/database';

export function PrintToolbar({ weekKey, view, maskAliases }: { weekKey: string; view: ViewMode; maskAliases: boolean }) {
  const href = (v: ViewMode, m: boolean) => `/weekly/${weekKey}/print?view=${v}&maskAliases=${m}`;

  return (
    <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2.5 border-b border-border-default bg-rail px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="segmented">
          <Link className="segmented-item" data-active={view === 'executive' ? 'true' : undefined} href={href('executive', maskAliases)}>
            Executive Brief
          </Link>
          <Link className="segmented-item" data-active={view === 'operational' ? 'true' : undefined} href={href('operational', maskAliases)}>
            Operational Brief
          </Link>
        </div>
        <Link
          className={`btn btn-sm btn-pill ${maskAliases ? 'border-accent-border bg-accent-tint text-accent' : ''}`}
          href={href(view, !maskAliases)}
        >
          {maskAliases ? <EyeOff size={14} strokeWidth={1.65} aria-hidden /> : <Eye size={14} strokeWidth={1.65} aria-hidden />}
          Mask Aliases: {maskAliases ? 'ON' : 'OFF'}
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <Link className="btn btn-sm btn-pill" href={weekKey === 'live' ? '/weekly?mode=live' : `/weekly/${weekKey}`}>
          <ArrowLeft size={14} strokeWidth={1.65} aria-hidden />
          กลับหน้าสรุป
        </Link>
        <button type="button" className="btn btn-primary btn-sm btn-pill" onClick={() => window.print()}>
          <Printer size={14} strokeWidth={1.65} aria-hidden />
          บันทึกเป็น PDF / พิมพ์
        </button>
      </div>
    </div>
  );
}
