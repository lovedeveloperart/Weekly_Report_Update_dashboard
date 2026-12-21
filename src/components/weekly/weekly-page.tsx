import { redirect } from 'next/navigation';
import { loadLiveData, loadSnapshotData, loadWeeklyContext } from '@/lib/weekly/load';
import { WeeklyReviewView, type WeeklyReviewProps } from './weekly-review-view';

type Ctx = NonNullable<Awaited<ReturnType<typeof loadWeeklyContext>>>;

/** Shared server renderer for /weekly (Live or viewer landing) and /weekly/[weekKey]. */
export async function renderWeekly(ctx: Ctx, target: { kind: 'live' } | { kind: 'snapshot'; weekKey: string }, viewerContext: WeeklyReviewProps['viewerContext']) {
  const team = ctx.role === 'admin' || ctx.role === 'editor';
  const common = {
    liveWeekKey: ctx.liveWeekKey,
    actionItems: ctx.actionItems,
    roster: ctx.roster,
    profile: ctx.profile,
    weeks: ctx.weeks.map(({ week_key, status }) => ({ week_key, status })),
    selectableDraftWeeks: team ? ctx.selectableDraftWeeks : [],
    viewerContext,
  };

  if (target.kind === 'live') {
    const live = await loadLiveData(ctx.supabase, ctx.meeting);
    return <WeeklyReviewView {...common} mode="live" weekKey={ctx.liveWeekKey} payload={live.payload} snapshot={null} comments={[]} signedUrls={live.signedUrls} />;
  }

  const data = await loadSnapshotData(ctx.supabase, target.weekKey, ctx.role, ctx.meeting);
  if (!data) redirect(ctx.role === 'viewer' ? '/weekly' : '/weekly?mode=live');
  return (
    <WeeklyReviewView
      {...common}
      mode={data.snapshot.status}
      weekKey={data.snapshot.week_key}
      payload={data.payload}
      snapshot={data.snapshot}
      comments={data.comments as never}
      signedUrls={data.signedUrls}
    />
  );
}
