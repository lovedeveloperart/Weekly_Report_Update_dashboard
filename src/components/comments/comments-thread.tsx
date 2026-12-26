'use client';

import { Flag, Send } from 'lucide-react';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { InternalBadge } from '@/components/ui/status-pill';
import { createCommentWithOptionalFollowupAction } from '@/lib/actions/comments-actions';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY } from '@/lib/domain/glossary';
import { formatBangkokDateTime } from '@/lib/domain/iso-week';
import type { CommentRow, CommentTargetType, ProfileRow, TeamRosterMember, Visibility } from '@/types/database';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function CommentsThread({
  targetType,
  targetId,
  comments,
  currentProfile,
  roster,
  workstreamId,
  snapshotId,
}: {
  targetType: CommentTargetType;
  targetId: string;
  comments: CommentRow[];
  currentProfile: Pick<ProfileRow, 'id' | 'role' | 'full_name'>;
  roster: TeamRosterMember[];
  workstreamId?: string;
  snapshotId?: string;
}) {
  const { meetingMode } = useMeetingMode();
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [flag, setFlag] = useState(false);
  const { run, error, pending } = useAction();
  const team = currentProfile.role !== 'viewer';
  const shown = meetingMode ? comments.filter((c) => c.visibility !== 'team_internal') : comments;
  const author = (id: string | null) => roster.find((m) => m.id === id)?.full_name ?? 'ไม่ทราบชื่อ';

  function choose(next: Visibility) {
    setVisibility(next);
    // A follow-up is leadership-facing, so an internal note can never be flagged (RF-4).
    if (next === 'team_internal') setFlag(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () =>
        createCommentWithOptionalFollowupAction({
          target_type: targetType,
          target_id: targetId,
          body,
          visibility,
          is_followup_flag: flag,
          workstream_id: workstreamId,
          snapshot_id: snapshotId,
        }),
      () => {
        setBody('');
        setFlag(false);
      },
    );
  }

  return (
    <div className="space-y-4">
      {shown.length === 0 ? <p className="caption py-2">ยังไม่มีความเห็น</p> : null}

      {shown.length ? (
        <ul className="space-y-2.5">
          {shown.map((c) => {
            const name = author(c.author_id);
            const isInternal = c.visibility === 'team_internal';
            return (
              <li
                key={c.id}
                className={`rounded-[9px] border p-3.5 ${
                  isInternal ? 'border-internal-border bg-internal-bg' : 'border-border-subtle bg-row-hover/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    aria-hidden
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10.5px] font-semibold ${
                      isInternal
                        ? 'border-internal-border bg-surface text-internal-ink'
                        : 'border-border-default bg-surface text-ink-secondary'
                    }`}
                  >
                    {initialsOf(name)}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="caption flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-primary">{name}</span>
                      <span className="tabular-nums">{formatBangkokDateTime(c.created_at)}</span>
                      {isInternal ? <InternalBadge /> : null}
                      {c.is_followup_flag ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-[1px] text-[11px] font-medium leading-[1.45] ${
                            c.is_resolved
                              ? 'border-ok-border bg-ok-bg text-ok-ink'
                              : 'border-accent-border bg-accent-tint text-accent'
                          }`}
                        >
                          <Flag size={10} strokeWidth={1.75} aria-hidden />
                          {c.is_resolved ? 'ดำเนินการแล้ว' : 'รอติดตาม'}
                        </span>
                      ) : null}
                    </p>
                    <p className="max-w-[68ch] whitespace-pre-wrap break-words text-[13.5px] leading-[1.65] text-ink-primary">
                      {c.body}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {meetingMode ? null : (
        <form onSubmit={submit} className="space-y-2.5 rounded-[9px] border border-border-default bg-subtle/40 p-3.5">
          <textarea
            className="input min-h-20 bg-surface"
            aria-label="เขียนความเห็น"
            placeholder="บันทึกความเห็นหรือข้อสรุปจากการประชุม…"
            value={body}
            maxLength={4000}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-4 text-[12.5px] leading-[1.45]">
            {team ? (
              <fieldset className="flex flex-wrap gap-3">
                <legend className="sr-only">การมองเห็น</legend>
                <label className="flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                  <input
                    type="radio"
                    className="accent-[var(--accent-primary)]"
                    name={`vis-${targetId}`}
                    checked={visibility === 'leadership_visible'}
                    onChange={() => choose('leadership_visible')}
                  />
                  {MICROCOPY.leadership}
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                  <input
                    type="radio"
                    className="accent-[var(--accent-primary)]"
                    name={`vis-${targetId}`}
                    checked={visibility === 'team_internal'}
                    onChange={() => choose('team_internal')}
                  />
                  {MICROCOPY.internal}
                </label>
              </fieldset>
            ) : null}
            <label
              className={`flex items-center gap-1.5 ${
                visibility === 'team_internal' ? 'cursor-not-allowed text-ink-muted' : 'cursor-pointer text-ink-secondary'
              }`}
            >
              <input
                type="checkbox"
                className="accent-[var(--accent-primary)]"
                checked={flag}
                disabled={visibility === 'team_internal'}
                onChange={(e) => setFlag(e.target.checked)}
              />
              {MICROCOPY.followupFlag}
            </label>
            <button className="btn btn-primary btn-sm ml-auto" disabled={pending || !body.trim()}>
              <Send size={13} strokeWidth={1.6} aria-hidden />
              ส่งความเห็น
            </button>
          </div>
          <ActionError message={error} />
        </form>
      )}
    </div>
  );
}
