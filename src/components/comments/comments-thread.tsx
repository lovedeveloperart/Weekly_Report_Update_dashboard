'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Flag, Lock, Pencil, Trash2 } from 'lucide-react';
import type { Comment, CommentTargetType, TeamRosterMember, UserRole, ViewerTier, Visibility } from '@/types/database';
import {
  createCommentWithOptionalFollowupAction,
  deleteCommentAction,
  updateOwnCommentAction,
} from '@/lib/actions/comments-actions';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { formatDateTime } from '@/lib/domain/datetime';
import { getBangkokIsoWeek } from '@/lib/domain/iso-week';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { ErrorBanner, textareaClass } from '@/components/ui/field';
import { cx } from '@/components/ui/tone';

export interface ThreadProfile {
  id: string;
  role: UserRole;
  full_name: string;
  viewer_tier?: ViewerTier | null;
}

type ThreadComment = Pick<Comment, 'id' | 'author_id' | 'body' | 'visibility' | 'is_followup_flag' | 'is_resolved' | 'created_at'>;

function raisedByLabel(p: ThreadProfile): string {
  if (p.role === 'viewer' && p.viewer_tier) return STATUS_LABELS.viewerTier[p.viewer_tier];
  return p.role === 'admin' ? 'Owner' : 'Team';
}

/**
 * Comments on any target, with an optional follow-up flag that raises an Action Item. The flag is only
 * possible on leadership-visible comments (RF-4): choosing "ภายในทีม" clears and disables it, and
 * viewers can only post leadership-visible comments. Meeting Mode removes the composer and every
 * internal comment from the DOM.
 */
export function CommentsThread({
  targetType,
  targetId,
  comments,
  roster,
  currentProfile,
  workstreamId,
  snapshotId,
}: {
  targetType: CommentTargetType;
  targetId: string;
  comments: ThreadComment[];
  roster: TeamRosterMember[];
  currentProfile: ThreadProfile;
  workstreamId?: string | null;
  snapshotId?: string | null;
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const isTeam = currentProfile.role === 'admin' || currentProfile.role === 'editor';
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('leadership_visible');
  const [followup, setFollowup] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const names = Object.fromEntries(roster.map((m) => [m.id, m.full_name]));

  const visible = comments.filter((c) => !(meetingMode && c.visibility === 'team_internal'));
  const effectiveVisibility: Visibility = isTeam ? visibility : 'leadership_visible';

  function chooseVisibility(v: Visibility) {
    setVisibility(v);
    if (v === 'team_internal') setFollowup(false);
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error ?? 'บันทึกไม่สำเร็จ');
      after?.();
      router.refresh();
    });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    const withFollowup = followup && effectiveVisibility === 'leadership_visible';
    run(
      () =>
        createCommentWithOptionalFollowupAction({
          comment: { target_type: targetType, target_id: targetId, body: text, visibility: effectiveVisibility },
          followup: withFollowup
            ? {
                title: text.slice(0, 280),
                raised_by_label: raisedByLabel(currentProfile),
                due_week: getBangkokIsoWeek().weekKey,
                snapshot_id: snapshotId ?? null,
                workstream_id: workstreamId ?? null,
              }
            : undefined,
        }),
      () => {
        setBody('');
        setFollowup(false);
      },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {visible.length === 0 ? <p className="text-[13px] leading-[1.6] text-ink-tertiary">ยังไม่มีคอมเมนต์</p> : null}
      <ul className="flex flex-col gap-2.5">
        {visible.map((c) => {
          const mine = c.author_id === currentProfile.id;
          const internal = c.visibility === 'team_internal';
          return (
            <li
              key={c.id}
              className={cx(
                'rounded-[8px] border px-4 py-3',
                internal ? 'border-dashed border-internal-border border-l-2 border-l-[var(--internal-stripe)] bg-internal-bg' : 'border-border-default bg-surface',
              )}
            >
              <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-[1.45] text-ink-tertiary">
                <span className="font-medium text-ink-primary">{(c.author_id && names[c.author_id]) || 'สมาชิก'}</span>
                <span className="tabular-nums">{formatDateTime(c.created_at)}</span>
                {internal ? (
                  <span className="inline-flex items-center gap-1 text-internal-ink">
                    <Lock size={12} strokeWidth={1.5} aria-hidden="true" /> Internal
                  </span>
                ) : null}
                {c.is_followup_flag ? (
                  <span className={cx('inline-flex items-center gap-1', c.is_resolved ? 'text-ok-ink' : 'text-accent')}>
                    <Flag size={13} strokeWidth={1.5} aria-hidden="true" /> {c.is_resolved ? 'ปิดรายการติดตามแล้ว' : 'รายการติดตาม'}
                  </span>
                ) : null}
                {!meetingMode && mine && editing !== c.id ? (
                  <span className="ml-auto flex gap-1">
                    <Button size="sm" variant="ghost" aria-label="แก้ไขคอมเมนต์" onClick={() => { setEditing(c.id); setEditBody(c.body); }}>
                      <Pencil size={13} strokeWidth={1.5} aria-hidden="true" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="ลบคอมเมนต์"
                      onClick={() => window.confirm('ลบคอมเมนต์นี้หรือไม่?') && run(() => deleteCommentAction({ id: c.id }))}
                    >
                      <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                    </Button>
                  </span>
                ) : null}
              </div>
              {editing === c.id ? (
                <div className="flex flex-col gap-2">
                  <textarea aria-label="แก้ไขข้อความ" rows={3} className={textareaClass} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" onClick={() => setEditing(null)}>
                      ยกเลิก
                    </Button>
                    <Button size="sm" variant="primary" disabled={pending || !editBody.trim()} onClick={() => run(() => updateOwnCommentAction({ id: c.id, body: editBody }), () => setEditing(null))}>
                      บันทึก
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="max-w-[68ch] whitespace-pre-wrap text-[13.5px] leading-[1.65] text-ink-primary">{c.body}</p>
              )}
            </li>
          );
        })}
      </ul>

      {meetingMode ? null : (
        <form onSubmit={submit} className="flex flex-col gap-2.5 rounded-[8px] border border-border-default bg-surface px-4 py-3">
          <textarea
            aria-label="เขียนคอมเมนต์"
            rows={3}
            className={textareaClass}
            value={body}
            maxLength={4000}
            onChange={(e) => setBody(e.target.value)}
            placeholder="เขียนคอมเมนต์หรือคำถามถึงทีม"
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {isTeam ? (
              <fieldset className="flex items-center gap-3">
                <legend className="sr-only">การมองเห็นคอมเมนต์</legend>
                {(['leadership_visible', 'team_internal'] as const).map((v) => (
                  <label key={v} className="flex items-center gap-1.5 text-[12.5px] leading-[1.45] text-ink-secondary">
                    <input
                      type="radio"
                      name={`vis-${targetId}`}
                      checked={visibility === v}
                      onChange={() => chooseVisibility(v)}
                      className="accent-[var(--accent-primary)]"
                    />
                    {STATUS_LABELS.visibilityForm[v]}
                  </label>
                ))}
              </fieldset>
            ) : null}
            <label
              className={cx('flex items-center gap-1.5 text-[12.5px] leading-[1.45]', effectiveVisibility === 'team_internal' ? 'text-ink-muted' : 'text-ink-secondary')}
              title={MICROCOPY.followupFlagHelp}
            >
              <input
                type="checkbox"
                checked={followup && effectiveVisibility === 'leadership_visible'}
                disabled={effectiveVisibility === 'team_internal'}
                onChange={(e) => setFollowup(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              {MICROCOPY.followupFlag}
            </label>
            <Button type="submit" variant="primary" size="sm" className="ml-auto" disabled={pending || !body.trim()}>
              ส่งคอมเมนต์
            </Button>
          </div>
          {error ? <ErrorBanner>{error}</ErrorBanner> : null}
        </form>
      )}
    </div>
  );
}
