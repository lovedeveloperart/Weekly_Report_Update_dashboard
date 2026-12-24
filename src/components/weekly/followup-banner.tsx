'use client';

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
    <section className="card border-l-[3px] !border-l-accent">
      <header className="card-head bg-accent-tint">
        <h2 className="section-title">ติดตามจากสัปดาห์ก่อน ({open.length})</h2>
        {open.length > limit ? (
          <button type="button" className="btn btn-sm" onClick={() => setExpanded(true)}>ดูทั้งหมด</button>
        ) : null}
      </header>
      <div className="card-body !py-2">
        {open.length ? (
          <ActionItemList items={open.slice(0, limit)} workstreams={workstreams} weekKeys={weekKeys} canEdit={canEdit} />
        ) : (
          <p className="caption py-2">{MICROCOPY.noActionItems}</p>
        )}
      </div>
    </section>
  );
}
