/**
 * Name of the non-sensitive Meeting Mode UI cookie. Lives in a plain module because values imported
 * from a 'use client' file arrive in Server Components as client references, not as the string.
 */
export const MEETING_COOKIE = 'cadence_meeting';

export function writeMeetingCookie(on: boolean) {
  document.cookie = on ? `${MEETING_COOKIE}=1; path=/; SameSite=Lax; max-age=43200` : `${MEETING_COOKIE}=; path=/; SameSite=Lax; max-age=0`;
}
