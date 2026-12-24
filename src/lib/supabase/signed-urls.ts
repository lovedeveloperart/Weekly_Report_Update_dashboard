import 'server-only';
import type { SnapshotPayloadV1 } from '@/types/database';
import { createAdminSupabaseClient } from './admin';
import { createServerSupabaseClient } from './server';

export const SIGNED_URL_TTL_SECONDS = 900;

export interface SignedPath {
  path: string;
  signedUrl: string | null;
  expiresAt: string | null;
}

interface SignOptions {
  source: 'deliverable' | 'snapshot';
  id: string;
  paths: string[];
  meetingMode?: boolean;
}

const payloadPaths = (payload: unknown) =>
  ((payload as SnapshotPayloadV1 | null)?.deliverables ?? []).flatMap((d) => [d.image_path, d.before_image_path]);

/** Paths the caller may see, decided entirely by their own RLS-scoped queries. */
async function authorisedPaths({ source, id, meetingMode }: SignOptions): Promise<Set<string> | null> {
  const supabase = await createServerSupabaseClient();
  if (source === 'deliverable') {
    const { data } = await supabase.from('deliverables').select('image_path, before_image_path').eq('id', id).maybeSingle();
    return data ? new Set([data.image_path, data.before_image_path].filter((p): p is string => Boolean(p))) : null;
  }
  const { data } = await supabase.from('weekly_snapshots').select('leadership_payload').eq('id', id).maybeSingle();
  if (!data) return null;
  const paths = payloadPaths(data.leadership_payload);
  if (!meetingMode) {
    // RLS returns no row here for viewers.
    const { data: internal } = await supabase.from('snapshot_internal_notes').select('internal_payload').eq('snapshot_id', id).maybeSingle();
    paths.push(...payloadPaths(internal?.internal_payload));
  }
  return new Set(paths.filter((p): p is string => Boolean(p)));
}

async function sign(paths: string[]): Promise<SignedPath[]> {
  if (paths.length === 0) return [];
  // Viewers have no direct storage SELECT, so signing uses the service role after authorisation.
  const { data } = await createAdminSupabaseClient().storage.from('deliverables').createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  const expiresAt = new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString();
  return paths.map((path) => {
    const hit = data?.find((d) => d.path === path && !d.error);
    return { path, signedUrl: hit?.signedUrl ?? null, expiresAt: hit?.signedUrl ? expiresAt : null };
  });
}

/**
 * For server rendering only: `rows` must come from the caller's own RLS-scoped query,
 * never from client input, because the paths are signed without a further check.
 */
export async function signRowPaths(
  rows: Array<{ image_path: string | null; before_image_path: string | null }>,
): Promise<Record<string, string | null>> {
  const paths = [...new Set(rows.flatMap((r) => [r.image_path, r.before_image_path]).filter((p): p is string => Boolean(p)))];
  return Object.fromEntries((await sign(paths)).map((s) => [s.path, s.signedUrl]));
}

/** Returns null when the caller cannot see the source record at all. */
export async function authoriseAndSign(options: SignOptions): Promise<SignedPath[] | null> {
  const allowed = await authorisedPaths(options);
  if (!allowed) return null;
  const paths = [...new Set(options.paths)].filter((p) => allowed.has(p));
  if (paths.length !== new Set(options.paths).size) return null;
  return sign(paths);
}

export async function signAuthorizedDeliverablePaths(options: SignOptions): Promise<SignedPath[]> {
  return (await authoriseAndSign(options)) ?? [];
}
