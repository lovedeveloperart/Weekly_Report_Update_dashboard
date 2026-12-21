import type { SnapshotDeliverable, SnapshotPayloadV1 } from '@/types/database';

type SnapshotLike = {
  featured_deliverable_ids: string[] | null;
  leadership_payload: Pick<SnapshotPayloadV1, 'deliverables'> | Record<string, never> | null;
};

/** `weekly_snapshots.featured_deliverable_ids` is the source of truth, in its order (blueprint §3.1). */
export function resolveFeaturedDeliverables(snapshot: SnapshotLike): SnapshotDeliverable[] {
  const deliverables = ((snapshot.leadership_payload as Partial<SnapshotPayloadV1> | null)?.deliverables ?? []) as SnapshotDeliverable[];
  const byId = new Map(deliverables.map((d) => [d.id, d]));
  return (snapshot.featured_deliverable_ids ?? []).flatMap((id) => {
    const d = byId.get(id);
    return d ? [d] : [];
  });
}

/** Keys that only ever hold team-internal material. */
const INTERNAL_KEYS = new Set(['internal_payload', 'snapshot_internal_notes', 'internalNotes', 'internal_notes']);

function strip(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .filter((v) => !(v && typeof v === 'object' && (v as { visibility?: unknown }).visibility === 'team_internal'))
      .map(strip);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!INTERNAL_KEYS.has(k)) out[k] = strip(v);
    }
    return out;
  }
  return value;
}

/**
 * Meeting Mode / print veil (RF-4): removes every `team_internal` row at any depth and every internal-notes
 * key, even for admin/editor and even on drafts. Returns `data` unchanged when neither mode is on.
 */
export function projectMeetingSafeView<T>(data: T, opts: { meetingMode: boolean; isPrint?: boolean }): T {
  if (!opts.meetingMode && !opts.isPrint) return data;
  return strip(data) as T;
}
