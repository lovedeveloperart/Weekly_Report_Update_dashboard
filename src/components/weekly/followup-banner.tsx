'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Flag } from 'lucide-react';
import type { ViewMode } from '@/types/database';
import { resolveActionItemAction } from '@/lib/actions/comments-actions';
import { MICROCOPY } from '@/lib/domain/glossary';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';

export interface BannerItem {
  id: string;
  title: string;
  raised_by_label: string;
  status: string;
  due_week: string | null;
  origin_week_key: string | null;
  workstream_name: string | null;
}

/** "ติดตามจากสัปดาห์ก่อน": open Action Items until closed (§5.1C). Hidden entirely when none are open. */
export function FollowupBanner({ items, canEdit, viewMode }: { items: BannerItem[]; canEdit: boolean; viewMode: ViewMode }) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const [expanded, setExpanded] = useState(false);
  const [pending, startTransition] = useTransition();
  const open = items.filter((i) => i.status === 'open');
  if (open.length === 0) return null;
  const limit = viewMode === 'executive' && !expanded ? 3 : open.length;
  const editing = canEdit && !meetingMode;

  return (
    <section data-present-anchor="followup" className="rounded-[8px] border border-accent-border border-l-[3px] border-l-accent bg-accent-tint px-5 py-3.5">
      <header className="mb-2 flex items-center justify-between gap-3">
        <p className="eyebrow-en flex items-center gap-1.5 text-accent">
          <Flag size={13} strokeWidth={1.5} aria-hidden="true" /> Follow-up from previous weeks
          <span className="normal-case tracking-normal">· {MICROCOPY.followupBannerTitle} ({open.length})</span>
        </p>
      </header>
      <ul className="flex flex-col gap-1.5">
        {open.slice(0, limit).map((i) => (
          <li key={i.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13.5px] leading-[1.55] text-ink-primary">
            <span className="font-medium">{i.raised_by_label}:</span>
            <span className="min-w-0 flex-1">{i.title}</span>
            <span className="text-[12px] text-ink-tertiary">
              {[i.workstream_name, i.origin_week_key ? `จาก ${i.origin_week_key.slice(5)}` : null].filter(Boolean).join(' · ')}
            </span>
            {editing ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await resolveActionItemAction({ id: i.id });
                    if (res.ok) router.refresh();
                  })
                }
              >
                <Check size={13} strokeWidth={1.5} aria-hidden="true" /> ปิดรายการ
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {open.length > limit ? (
        <button type="button" onClick={() => setExpanded(true)} className="mt-2 text-[12.5px] font-medium text-accent hover:underline">
          ดูทั้งหมด ({open.length})
        </button>
      ) : null}
    </section>
  );
}
