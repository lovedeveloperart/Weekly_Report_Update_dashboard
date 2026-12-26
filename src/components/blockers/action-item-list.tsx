'use client';

import { Check, Flag } from 'lucide-react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { resolveActionItemAction } from '@/lib/actions/comments-actions';
import { useAction } from '@/lib/client/use-action';
import type { ActionItemRow } from '@/types/database';

export function ActionItemList({
  items,
  workstreams,
  canEdit,
  weekKeys = {},
}: {
  items: ActionItemRow[];
  workstreams: Array<{ id: string; name: string }>;
  canEdit: boolean;
  /** snapshot id -> week key, to show where a follow-up was raised. */
  weekKeys?: Record<string, string>;
}) {
  const { meetingMode } = useMeetingMode();
  const { run, error, pending } = useAction();

  return (
    <>
      <ActionError message={error} />
      <ul className="divide-y divide-border-subtle">
        {items.map((a) => {
          const wsName = workstreams.find((w) => w.id === a.workstream_id)?.name;
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <Flag size={14} strokeWidth={1.6} aria-hidden className="shrink-0 text-accent" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="break-words text-[13.5px] leading-[1.55] text-ink-primary">
                  {a.raised_by_label ? <strong className="font-semibold">{a.raised_by_label}: </strong> : null}
                  {a.title}
                </p>
                <div className="caption flex flex-wrap items-center gap-2">
                  {wsName ? <span>{wsName}</span> : null}
                  {a.snapshot_id && weekKeys[a.snapshot_id] ? (
                    <span className="rounded-full border border-border-default bg-subtle px-2 py-[1px] font-mono text-[11px] tabular-nums">
                      จาก {weekKeys[a.snapshot_id].slice(5)}
                    </span>
                  ) : null}
                  {a.due_week ? (
                    <span className="rounded-full border border-warn-border bg-warn-bg px-2 py-[1px] font-mono text-[11px] tabular-nums text-warn-ink">
                      กำหนด {a.due_week.slice(5)}
                    </span>
                  ) : null}
                </div>
              </div>
              {canEdit && !meetingMode ? (
                <button
                  type="button"
                  className="btn btn-sm btn-pill"
                  disabled={pending}
                  onClick={() => run(() => resolveActionItemAction(a.id, true))}
                >
                  <Check size={13} strokeWidth={1.7} aria-hidden />
                  ปิดรายการ
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
