import Link from 'next/link';
import { redirect } from 'next/navigation';
import { resolveWeeklyLandingTarget } from '@/components/weekly/weekly-landing';
import { WeeklyReviewView } from '@/components/weekly/weekly-review-view';
import { loadLiveInput, loadRoster } from '@/lib/data/live';
import { requireProfile } from '@/lib/data/session';
import { loadWeeklyShell } from '@/lib/data/weekly';
import { MICROCOPY } from '@/lib/domain/glossary';
import { getSelectableDraftWeeks } from '@/lib/domain/iso-week';
import { buildLivePayload } from '@/lib/domain/live-payload';
import { signRowPaths } from '@/lib/supabase/signed-urls';

export default async function WeeklyPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  const { supabase, profile, canEdit } = await requireProfile();
  const shell = await loadWeeklyShell(supabase);
  const target = resolveWeeklyLandingTarget({ role: profile.role, modeParam: mode, latestPublishedWeekKey: shell.latestPublished?.week_key ?? null });
  if (target.kind === 'snapshot') redirect(`/weekly/${target.weekKey}`);

  const [input, roster] = await Promise.all([loadLiveInput(supabase, canEdit), loadRoster(supabase)]);
  const live = buildLivePayload(input);
  const published = shell.weeks.filter((w) => w.status === 'published').map((w) => w.week_key);

  return (
    <div className="space-y-4">
      {profile.role === 'viewer' ? (
        <p className="rounded-[6px] border border-accent-border bg-accent-tint px-3 py-2 text-[13px] leading-[1.55]">
          {shell.latestPublished ? (
            <>Live · สัปดาห์ {live.week_key} (ยังไม่ปิดรอบสรุป) · <Link className="link" href={`/weekly/${shell.latestPublished.week_key}`}>กลับไปสรุปรอบล่าสุด ({shell.latestPublished.week_key.slice(5)})</Link></>
          ) : MICROCOPY.noPublished}
        </p>
      ) : null}
      <WeeklyReviewView
        mode="live"
        liveData={live}
        profile={profile}
        roster={roster}
        actionItems={shell.actionItems}
        comments={[]}
        signedUrls={await signRowPaths(live.deliverables)}
        weeks={shell.weeks}
        draftWeeks={getSelectableDraftWeeks(new Date(), published)}
        weekKeys={shell.weekKeys}
        meetingDay={shell.meetingDay}
      />
    </div>
  );
}
