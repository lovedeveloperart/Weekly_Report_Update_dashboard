import type { UserRole } from '@/types/database';

export type WeeklyLandingTarget = { kind: 'live' } | { kind: 'snapshot'; weekKey: string };

/** Viewers land on the latest published week (locked decision); the team lands on Live. */
export function resolveWeeklyLandingTarget(opts: {
  role: UserRole;
  modeParam?: string;
  latestPublishedWeekKey: string | null;
}): WeeklyLandingTarget {
  if (opts.role !== 'viewer' || opts.modeParam === 'live' || !opts.latestPublishedWeekKey) return { kind: 'live' };
  return { kind: 'snapshot', weekKey: opts.latestPublishedWeekKey };
}
