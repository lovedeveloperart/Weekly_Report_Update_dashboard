import type { SnapshotDeliverable, WeeklySnapshotRow } from '@/types/database';

/** `weekly_snapshots.featured_deliverable_ids` wins over the frozen `is_featured` flags. */
export function resolveFeaturedDeliverables(
  snapshot: Pick<WeeklySnapshotRow, 'featured_deliverable_ids' | 'leadership_payload'>,
): SnapshotDeliverable[] {
  const byId = new Map((snapshot.leadership_payload.deliverables ?? []).map((d) => [d.id, d]));
  return (snapshot.featured_deliverable_ids ?? []).flatMap((id) => byId.get(id) ?? []);
}

const INTERNAL_KEYS = new Set(['internalNotes', 'internal_payload']);
const isInternal = (value: unknown) =>
  typeof value === 'object' && value !== null && (value as { visibility?: unknown }).visibility === 'team_internal';

function strip(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => !isInternal(item)).map(strip);
  if (typeof value !== 'object' || value === null || value instanceof Date) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, v]) => !INTERNAL_KEYS.has(key) && !isInternal(v))
      .map(([key, v]) => [key, strip(v)]),
  );
}

/** Removes team-internal records before anything is rendered on a shared screen or on paper. */
export function projectMeetingSafeView<T>(data: T, opts: { meetingMode: boolean; isPrint?: boolean }): T {
  return opts.meetingMode || opts.isPrint ? (strip(data) as T) : data;
}
