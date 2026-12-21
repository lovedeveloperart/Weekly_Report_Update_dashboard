import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loadWeeklyContext } from '@/lib/weekly/load';
import { resolveWeeklyLandingTarget } from '@/components/weekly/weekly-landing';
import { renderWeekly } from '@/components/weekly/weekly-page';

export const metadata: Metadata = { title: 'Weekly Review' };

/**
 * /weekly: viewers land on the latest published snapshot (Option A, locked); `?mode=live` or a cold
 * start shows Live (leadership_visible only for viewers). Admin/editor always land on Live.
 */
export default async function WeeklyPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  const ctx = await loadWeeklyContext();
  if (!ctx) redirect('/login');
  const latest = ctx.latestPublished;
  const target = resolveWeeklyLandingTarget({ role: ctx.role, modeParam: mode, latestPublishedWeekKey: latest?.week_key ?? null });

  const viewerContext =
    ctx.role !== 'viewer'
      ? null
      : target.kind === 'snapshot'
        ? { kind: 'latest' as const, weekKey: target.weekKey, publishedAt: latest?.published_at ?? null }
        : latest
          ? { kind: 'live' as const, latestWeekKey: latest.week_key }
          : { kind: 'cold-start' as const };

  return renderWeekly(ctx, target, viewerContext);
}
