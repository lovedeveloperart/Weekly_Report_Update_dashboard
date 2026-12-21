import type { UserRole } from '@/types/database';

export type WeeklyLandingTarget = { kind: 'live' } | { kind: 'snapshot'; weekKey: string };

/**
 * Locked Viewer landing (Option A): viewers open the latest published snapshot unless they asked for
 * Live (`?mode=live`); with nothing published yet they fall back to Live. Admin/editor always land on Live.
 */
export function resolveWeeklyLandingTarget(opts: { role: UserRole; modeParam?: string; latestPublishedWeekKey: string | null }): WeeklyLandingTarget {
  if (opts.role !== 'viewer' || opts.modeParam === 'live' || !opts.latestPublishedWeekKey) return { kind: 'live' };
  return { kind: 'snapshot', weekKey: opts.latestPublishedWeekKey };
}
