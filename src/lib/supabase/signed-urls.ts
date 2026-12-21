import { createServerSupabaseClient } from './server';
import { createAdminSupabaseClient } from './admin';
import type { SnapshotPayloadV1 } from '@/types/database';

export const SIGNED_URL_TTL_SECONDS = 900;

export type SignedItem = { path: string; signedUrl: string | null; expiresAt: string | null };
export type SignRequest = { source: 'deliverable' | 'snapshot'; id: string; paths: string[]; meetingMode?: boolean };

export class DeliverableAccessError extends Error {
  constructor(public readonly status: 401 | 403 | 404) {
    super(`deliverable access denied (${status})`);
  }
}

function payloadPaths(payload: unknown): string[] {
  const deliverables = (payload as Partial<SnapshotPayloadV1> | null)?.deliverables ?? [];
  return deliverables.flatMap((d) => [d.image_path, d.before_image_path]).filter((p): p is string => Boolean(p));
}

/**
 * Paths the caller may see for one deliverable or snapshot, checked with the caller's own JWT so RLS
 * decides (blueprint §4.4): viewers only reach leadership_visible rows and published snapshots.
 * Internal snapshot paths are included only for admin/editor outside Meeting Mode.
 */
async function authorizedPaths(req: SignRequest): Promise<Set<string>> {
  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new DeliverableAccessError(401);

  if (req.source === 'deliverable') {
    const { data } = await supabase.from('deliverables').select('image_path, before_image_path').eq('id', req.id).maybeSingle();
    if (!data) throw new DeliverableAccessError(404);
    return new Set([data.image_path, data.before_image_path].filter((p): p is string => Boolean(p)));
  }

  const { data: snap } = await supabase.from('weekly_snapshots').select('leadership_payload').eq('id', req.id).maybeSingle();
  if (!snap) throw new DeliverableAccessError(404);
  const allowed = new Set(payloadPaths(snap.leadership_payload));

  if (!req.meetingMode) {
    const { data: role } = await supabase.rpc('current_user_role');
    if (role === 'admin' || role === 'editor') {
      const { data: notes } = await supabase
        .from('snapshot_internal_notes')
        .select('internal_payload')
        .eq('snapshot_id', req.id)
        .maybeSingle();
      for (const p of payloadPaths(notes?.internal_payload)) allowed.add(p);
    }
  }
  return allowed;
}

/**
 * Mints 15-minute signed URLs after an RLS-scoped authorization check. Throws DeliverableAccessError
 * (401/403/404) when the caller may not see the target or any requested path. Purged objects come
 * back as `signedUrl: null` so the UI can show the "image deleted" placeholder.
 */
export async function signAuthorizedDeliverablePaths(req: SignRequest): Promise<SignedItem[]> {
  const allowed = await authorizedPaths(req);
  const paths = [...new Set(req.paths)];
  if (paths.some((p) => !allowed.has(p))) throw new DeliverableAccessError(403);
  if (paths.length === 0) return [];

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.storage.from('deliverables').createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  if (error) throw error;
  const expiresAt = new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString();
  const byPath = new Map((data ?? []).map((d) => [d.path, d]));
  return paths.map((path) => {
    const item = byPath.get(path);
    return item && !item.error && item.signedUrl
      ? { path, signedUrl: item.signedUrl, expiresAt }
      : { path, signedUrl: null, expiresAt: null };
  });
}

/**
 * Batch signing for Server Components. ONLY pass paths taken from rows the caller just read with the
 * user-scoped (RLS) client: that read is the authorization check.
 */
export async function signPathsFromRlsRows(paths: (string | null | undefined)[]): Promise<Record<string, string | null>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {};
  const admin = createAdminSupabaseClient();
  const { data } = await admin.storage.from('deliverables').createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);
  const out: Record<string, string | null> = Object.fromEntries(unique.map((p) => [p, null]));
  for (const item of data ?? []) if (item.path && !item.error && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}
