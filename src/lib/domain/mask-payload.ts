import type { SnapshotPayloadV1 } from '@/types/database';

/**
 * Removes real distributor names before masked content leaves the server: the entity field
 * itself and any mention of that name inside free text (headline, notes, task titles).
 */
export function maskDistributorNames<T>(data: T, payload: SnapshotPayloadV1): T {
  const names = payload.workstreams
    .flatMap((w) => (w.cycles ?? []).flatMap((c) => c.entities))
    .map((e) => [e.display_name, e.alias_code] as const)
    .filter(([name, alias]) => name && name !== alias)
    .sort((a, b) => b[0].length - a[0].length);

  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return names.reduce((text, [name, alias]) => text.split(name).join(alias), value);
    if (Array.isArray(value)) return value.map(walk);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
  };
  return walk(data) as T;
}
