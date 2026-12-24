'use client';

import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { InternalBadge } from '@/components/ui/status-pill';
import { createCommentWithOptionalFollowupAction } from '@/lib/actions/comments-actions';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY } from '@/lib/domain/glossary';
import { formatBangkokDateTime } from '@/lib/domain/iso-week';
import type { CommentRow, CommentTargetType, ProfileRow, TeamRosterMember, Visibility } from '@/types/database';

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
      () => createCommentWithOptionalFollowupAction({ target_type: targetType, target_id: targetId, body, visibility, is_followup_flag: flag, workstream_id: workstreamId, snapshot_id: snapshotId }),
      () => { setBody(''); setFlag(false); },
    );
  }

  return (
    <div className="space-y-3">
      {shown.length === 0 ? <p className="caption">ยังไม่มีความเห็น</p> : null}
      <ul className="space-y-2">
        {shown.map((c) => (
          <li key={c.id} className={`rounded-[6px] border border-border-subtle p-3 ${c.visibility === 'team_internal' ? 'internal-row' : ''}`}>
            <p className="caption flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink-secondary">{author(c.author_id)}</span>
              <span className="tabular-nums">{formatBangkokDateTime(c.created_at)}</span>
              {c.visibility === 'team_internal' ? <InternalBadge /> : null}
              {c.is_followup_flag ? <span>{c.is_resolved ? 'ดำเนินการแล้ว' : 'รอติดตาม'}</span> : null}
            </p>
            <p className="mt-1 max-w-[68ch] whitespace-pre-wrap break-words leading-[1.65]">{c.body}</p>
          </li>
        ))}
      </ul>
      {meetingMode ? null : (
        <form onSubmit={submit} className="space-y-2">
          <textarea className="input min-h-16" aria-label="เขียนความเห็น" value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} />
          <div className="flex flex-wrap items-center gap-4 text-[12px] leading-[1.45]">
            {team ? (
              <fieldset className="flex gap-3">
                <legend className="sr-only">การมองเห็น</legend>
                <label className="flex items-center gap-1"><input type="radio" name={`vis-${targetId}`} checked={visibility === 'leadership_visible'} onChange={() => choose('leadership_visible')} />{MICROCOPY.leadership}</label>
                <label className="flex items-center gap-1"><input type="radio" name={`vis-${targetId}`} checked={visibility === 'team_internal'} onChange={() => choose('team_internal')} />{MICROCOPY.internal}</label>
              </fieldset>
            ) : null}
            <label className="flex items-center gap-1"><input type="checkbox" checked={flag} disabled={visibility === 'team_internal'} onChange={(e) => setFlag(e.target.checked)} />{MICROCOPY.followupFlag}</label>
            <button className="btn btn-primary btn-sm ml-auto" disabled={pending || !body.trim()}>ส่งความเห็น</button>
          </div>
          <ActionError message={error} />
        </form>
      )}
    </div>
  );
}
