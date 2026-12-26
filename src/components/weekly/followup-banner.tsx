'use client';

import { Flag } from 'lucide-react';
import { useState } from 'react';
import { ActionItemList } from '@/components/blockers/action-item-list';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { MICROCOPY } from '@/lib/domain/glossary';
import type { ActionItemRow } from '@/types/database';

export function FollowupBanner({
  items,
  workstreams,
  weekKeys,
  canEdit,
}: {
  items: ActionItemRow[];
  workstreams: Array<{ id: string; name: string }>;
  weekKeys: Record<string, string>;
  canEdit: boolean;
}) {
  const { viewMode } = useMeetingMode();
  const [expanded, setExpanded] = useState(false);
  const open = items.filter((a) => a.status === 'open');
  const limit = viewMode === 'executive' && !expanded ? 3 : open.length;

  return (
    <section className="card overflow-hidden border-accent-border">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-accent-border/70 bg-accent-tint px-5 py-3">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold leading-[1.4] text-ink-primary">
          <Flag size={15} strokeWidth={1.6} aria-hidden className="text-accent" />
          <span>ติดตามจากสัปดาห์ก่อน</span>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-accent-border bg-surface px-1.5 font-mono text-[11px] font-semibold leading-none tabular-nums text-accent">
            {open.length}
          </span>
        </h2>
        {open.length > limit ? (
          <button type="button" className="btn btn-sm" onClick={() => setExpanded(true)}>
            ดูทั้งหมด ({open.length})
          </button>
        ) : null}
      </header>
      <div className="px-5 py-2">
        {open.length ? (
          <ActionItemList items={open.slice(0, limit)} workstreams={workstreams} weekKeys={weekKeys} canEdit={canEdit} />
        ) : (
          <p className="caption py-2.5">{MICROCOPY.noActionItems}</p>
        )}
      </div>
    </section>
  );
}
