'use client';

import { Flag } from 'lucide-react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { resolveActionItemAction } from '@/lib/actions/comments-actions';
import { useAction } from '@/lib/client/use-action';
import type { ActionItemRow } from '@/types/database';

export function ActionItemList({
  items,
  workstreams,
  canEdit,
}: {
  items: ActionItemRow[];
  workstreams: Array<{ id: string; name: string }>;
  canEdit: boolean;
}) {
  const { meetingMode } = useMeetingMode();
  const { run, error, pending } = useAction();
  return (
    <>
      <ActionError message={error} />
      <ul className="divide-y divide-border-subtle">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
            <Flag size={13} strokeWidth={1.5} aria-hidden className="text-accent" />
            <span className="min-w-0 flex-1 break-words leading-[1.6]">
              {a.raised_by_label ? <strong className="font-medium">{a.raised_by_label}: </strong> : null}
              {a.title}
            </span>
            <span className="caption">{workstreams.find((w) => w.id === a.workstream_id)?.name}</span>
            {canEdit && !meetingMode ? (
              <button type="button" className="btn btn-sm" disabled={pending} onClick={() => run(() => resolveActionItemAction(a.id, true))}>ปิดรายการ</button>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
