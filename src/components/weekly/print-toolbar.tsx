'use client';

import Link from 'next/link';
import type { ViewMode } from '@/types/database';

export function PrintToolbar({ weekKey, view, maskAliases }: { weekKey: string; view: ViewMode; maskAliases: boolean }) {
  const href = (v: ViewMode, m: boolean) => `/weekly/${weekKey}/print?view=${v}&maskAliases=${m}`;
  const item = (active: boolean) => `btn btn-sm ${active ? 'btn-primary' : ''}`;
  return (
    <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border-default bg-subtle px-4 py-2">
      <Link className={item(view === 'executive')} href={href('executive', maskAliases)}>Executive Brief</Link>
      <Link className={item(view === 'operational')} href={href('operational', maskAliases)}>Operational Brief</Link>
      <Link className={item(maskAliases)} href={href(view, !maskAliases)}>Mask Aliases: {maskAliases ? 'ON' : 'OFF'}</Link>
      <Link className="btn btn-sm ml-auto" href={weekKey === 'live' ? '/weekly?mode=live' : `/weekly/${weekKey}`}>กลับหน้าสรุป</Link>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>บันทึกเป็น PDF / พิมพ์</button>
    </div>
  );
}
