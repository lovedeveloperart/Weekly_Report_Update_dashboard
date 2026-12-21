/**
 * Distinguishes "the database is unreachable / paused" (free tier pauses after 7 idle days) from
 * ordinary query errors, so pages can show the calm resume notice instead of a 500 (RF-5).
 */
export const SUPABASE_TIMEOUT_MS = 8000;

export function isSupabaseUnavailable(error: unknown): boolean {
  if (!error) return false;
  const e = error as { message?: string; status?: number; code?: string; name?: string };
  if (typeof e.status === 'number' && (e.status === 503 || e.status === 504 || e.status >= 520)) return true;
  const text = `${e.name ?? ''} ${e.code ?? ''} ${e.message ?? ''}`;
  return /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|AbortError|TimeoutError|timed out|network|project is paused|PGRST00[0-3]/i.test(
    text,
  );
}

export function timeoutSignal(): AbortSignal {
  return AbortSignal.timeout(SUPABASE_TIMEOUT_MS);
}
