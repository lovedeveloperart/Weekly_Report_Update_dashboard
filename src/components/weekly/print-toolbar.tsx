'use client';

import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff, Printer } from 'lucide-react';
import { cx } from '@/components/ui/tone';

/** On-screen preview bar (hidden in print): view, alias mask, back, print / save as PDF. */
export function PrintToolbar({ weekKey, view, maskAliases, backHref }: { weekKey: string; view: 'executive' | 'operational'; maskAliases: boolean; backHref: string }) {
  const href = (v: string, m: boolean) => `/weekly/${weekKey}/print?view=${v}&maskAliases=${m}`;
  const pill = (active: boolean) =>
    cx('rounded-[5px] px-2.5 py-1 text-[12.5px] leading-[1.45]', active ? 'bg-surface font-medium text-accent shadow-[0_0_0_1px_var(--border-default)]' : 'text-ink-secondary hover:text-ink-primary');
  return (
    <div className="no-print sticky top-0 z-20 border-b border-border-default bg-subtle">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-3 px-6 py-2.5">
        <Link href={backHref} className="inline-flex items-center gap-1 text-[13px] text-ink-secondary hover:text-ink-primary">
          <ArrowLeft size={15} strokeWidth={1.5} aria-hidden="true" /> กลับหน้าสรุป
        </Link>
        <div role="group" aria-label="ประเภทเอกสาร" className="inline-flex rounded-[6px] bg-inset p-0.5">
          <Link href={href('executive', maskAliases)} className={pill(view === 'executive')} aria-current={view === 'executive' ? 'page' : undefined}>
            Executive Brief
          </Link>
          <Link href={href('operational', maskAliases)} className={pill(view === 'operational')} aria-current={view === 'operational' ? 'page' : undefined}>
            Operational Brief
          </Link>
        </div>
        <Link
          href={href(view, !maskAliases)}
          className={cx('inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[13px] font-medium', maskAliases ? 'border-accent bg-accent text-white' : 'border-border-default bg-surface text-ink-primary')}
        >
          {maskAliases ? <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={15} strokeWidth={1.5} aria-hidden="true" />}
          Mask Aliases: {maskAliases ? 'ON' : 'OFF'}
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-accent px-3.5 text-[13.5px] font-medium text-white hover:bg-accent-hover"
        >
          <Printer size={15} strokeWidth={1.5} aria-hidden="true" /> บันทึกเป็น PDF / พิมพ์ (Ctrl+P)
        </button>
      </div>
    </div>
  );
}
