import Link from 'next/link';
import { redirect } from 'next/navigation';
import { WeeklyReviewView } from '@/components/weekly/weekly-review-view';
import { loadRoster } from '@/lib/data/live';
import { requireProfile } from '@/lib/data/session';
import { loadSnapshot, loadWeeklyShell } from '@/lib/data/weekly';
import { formatBangkokDateTime } from '@/lib/domain/iso-week';
import { signRowPaths } from '@/lib/supabase/signed-urls';
import { weekKey as weekKeySchema } from '@/lib/validation/schemas';

export default async function WeekPage({ params }: { params: Promise<{ weekKey: string }> }) {
  const { weekKey } = await params;
  if (!weekKeySchema.safeParse(weekKey).success) redirect('/weekly');
  const { supabase, profile, canEdit } = await requireProfile();
  const found = await loadSnapshot(supabase, weekKey, canEdit);
  // Drafts are invisible to viewers: same redirect as a week that does not exist.
  if (!found || (!canEdit && found.snapshot.status !== 'published')) redirect('/weekly');

  const [shell, roster] = await Promise.all([loadWeeklyShell(supabase), loadRoster(supabase)]);
  const { snapshot, internalNotes, comments } = found;

  return (
    <div className="space-y-4">
      {profile.role === 'viewer' && shell.latestPublished?.week_key === weekKey && snapshot.published_at ? (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-accent-border bg-accent-tint px-3 py-2 text-[13px] leading-[1.55]">
          <span>กำลังดูสรุปรอบล่าสุด ({weekKey}) · เผยแพร่เมื่อ {formatBangkokDateTime(snapshot.published_at)}</span>
          <Link className="btn btn-sm" href="/weekly?mode=live">เปิด Live สัปดาห์นี้</Link>
        </p>
      ) : null}
      <WeeklyReviewView
        key={snapshot.id}
        mode="snapshot"
        snapshot={snapshot}
        internalNotes={internalNotes}
        profile={profile}
        roster={roster}
        actionItems={shell.actionItems}
        comments={comments}
        signedUrls={await signRowPaths(snapshot.leadership_payload.deliverables)}
        weeks={shell.weeks}
        weekKeys={shell.weekKeys}
        meetingDay={shell.meetingDay}
      />
    </div>
  );
}
