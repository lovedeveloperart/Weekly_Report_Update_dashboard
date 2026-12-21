import 'server-only';
import { cookies } from 'next/headers';
import { MEETING_COOKIE } from '@/lib/meeting-cookie';

/**
 * True while the browser is in Meeting Mode. Server Components then omit every team_internal row and
 * internal note from the response, so nothing confidential exists in the DOM or in the RSC payload
 * while the screen is shared (RF-4). The flag only ever removes data; it never grants access.
 */
export async function isMeetingModeRequest(): Promise<boolean> {
  return (await cookies()).get(MEETING_COOKIE)?.value === '1';
}

export function leadershipOnly<T extends { visibility?: string | null }>(rows: T[] | null | undefined, meeting: boolean): T[] {
  return (rows ?? []).filter((r) => !meeting || r.visibility !== 'team_internal');
}
