/**
 * Bangkok ISO-week math (Mon–Sun, `IYYY-"W"IW`). Mirrors the SQL in prepare/publish so the UI
 * offers exactly the weeks the RPCs accept (RF-3).
 */
import { tz } from '@date-fns/tz';
import { differenceInCalendarDays, format, getISOWeek, getISOWeekYear, startOfISOWeek, addDays } from 'date-fns';

export const BANGKOK_TZ = 'Asia/Bangkok';
const bkk = tz(BANGKOK_TZ);
const WEEK_KEY_RE = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/;
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export interface IsoWeek {
  weekKey: string;
  /** `yyyy-MM-dd` (Monday) */
  weekStart: string;
  /** `yyyy-MM-dd` (Sunday) */
  weekEnd: string;
}

export function getBangkokIsoWeek(date: Date = new Date()): IsoWeek {
  const year = getISOWeekYear(date, { in: bkk });
  const week = getISOWeek(date, { in: bkk });
  const monday = startOfISOWeek(date, { in: bkk });
  return {
    weekKey: `${year}-W${String(week).padStart(2, '0')}`,
    weekStart: format(monday, 'yyyy-MM-dd'),
    weekEnd: format(addDays(monday, 6), 'yyyy-MM-dd'),
  };
}

/** Calendar bounds of a week key; throws for malformed keys and weeks the year does not have. */
export function getWeekBounds(weekKey: string): { weekStart: string; weekEnd: string } {
  const m = WEEK_KEY_RE.exec(weekKey);
  if (!m) throw new Error(`Invalid ISO week_key format: ${weekKey}`);
  const year = Number(m[1]);
  const week = Number(m[2]);
  // Jan 4 is always in ISO week 1. Pure UTC date arithmetic: no time-zone involvement.
  const jan4 = Date.UTC(year, 0, 4);
  const jan4Weekday = (new Date(jan4).getUTCDay() + 6) % 7; // Mon = 0
  const start = new Date(jan4 - jan4Weekday * 86_400_000 + (week - 1) * 7 * 86_400_000);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (getBangkokIsoWeek(new Date(`${iso(start)}T12:00:00+07:00`)).weekKey !== weekKey) {
    throw new Error(`ISO week ${weekKey} does not exist in calendar`);
  }
  return { weekStart: iso(start), weekEnd: iso(end) };
}

/** Sunday 23:59:59.999 Bangkok of the given week. */
export function weekEndInstant(weekKey: string): Date {
  return new Date(`${getWeekBounds(weekKey).weekEnd}T23:59:59.999+07:00`);
}

/** `now` for the current (or a future) week; Sunday 23:59:59.999+07 for a past week. */
export function computeBangkokCutoff(weekKey: string, now: Date): Date {
  const end = weekEndInstant(weekKey);
  return end.getTime() < now.getTime() ? end : now;
}

/** Weeks a draft may be prepared for: current, then the immediately preceding one, minus published. */
export function getSelectableDraftWeeks(now: Date, publishedWeekKeys: string[]): string[] {
  const published = new Set(publishedWeekKeys);
  const current = getBangkokIsoWeek(now).weekKey;
  const previous = getBangkokIsoWeek(new Date(now.getTime() - 7 * 86_400_000)).weekKey;
  return [current, previous].filter((k) => !published.has(k));
}

/** Whole Bangkok calendar days since `openedAt` (0 = opened today; never negative). */
export function computeIssueAgeDays(openedAt: string, refDate: Date = new Date()): number {
  return Math.max(0, differenceInCalendarDays(refDate, new Date(openedAt), { in: bkk }));
}

/** `14–20 ธ.ค. 2026`, `30 พ.ย. – 6 ธ.ค. 2026`, `28 ธ.ค. 2026 – 3 ม.ค. 2027` (Gregorian years). */
export function formatThaiWeekRange(weekStart: string, weekEnd: string): string {
  const [sy, sm, sd] = weekStart.split('-').map(Number);
  const [ey, em, ed] = weekEnd.split('-').map(Number);
  if (sy !== ey) return `${sd} ${THAI_MONTHS[sm - 1]} ${sy} – ${ed} ${THAI_MONTHS[em - 1]} ${ey}`;
  if (sm !== em) return `${sd} ${THAI_MONTHS[sm - 1]} – ${ed} ${THAI_MONTHS[em - 1]} ${ey}`;
  return `${sd}–${ed} ${THAI_MONTHS[em - 1]} ${ey}`;
}

/** `2026-W51 · 14–20 ธ.ค. 2026` */
export function formatWeekLabel(weekKey: string): string {
  const { weekStart, weekEnd } = getWeekBounds(weekKey);
  return `${weekKey} · ${formatThaiWeekRange(weekStart, weekEnd)}`;
}

/** The `n` week keys ending at `weekKey` (oldest first), crossing year boundaries correctly. */
export function recentWeekKeys(weekKey: string, n: number): string[] {
  const monday = new Date(`${getWeekBounds(weekKey).weekStart}T12:00:00+07:00`).getTime();
  return Array.from({ length: n }, (_, i) => getBangkokIsoWeek(new Date(monday - (n - 1 - i) * 7 * 86_400_000)).weekKey);
}
