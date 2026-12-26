// ISO Monday-Sunday weeks in Asia/Bangkok. Thailand has no DST, so a fixed +07:00 is exact.
const BKK_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** Bangkok calendar date as a UTC-midnight timestamp, so date maths never shifts zones. */
function bangkokDay(date: Date): number {
  return Math.floor((date.getTime() + BKK_OFFSET_MS) / DAY_MS) * DAY_MS;
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const mondayOf = (day: number) => day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS;

function weekKeyOfMonday(monday: number): string {
  const thursday = new Date(monday + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY_MS)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

function mondayOfWeekKey(weekKey: string): number {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) throw new Error(`Invalid week key: ${weekKey}`);
  return mondayOf(Date.UTC(Number(match[1]), 0, 4)) + (Number(match[2]) - 1) * 7 * DAY_MS;
}

export function getBangkokIsoWeek(date: Date = new Date()): { weekKey: string; weekStart: string; weekEnd: string } {
  const monday = mondayOf(bangkokDay(date));
  return { weekKey: weekKeyOfMonday(monday), weekStart: isoDate(monday), weekEnd: isoDate(monday + 6 * DAY_MS) };
}

export function weekRangeOf(weekKey: string): { weekStart: string; weekEnd: string } {
  const monday = mondayOfWeekKey(weekKey);
  return { weekStart: isoDate(monday), weekEnd: isoDate(monday + 6 * DAY_MS) };
}

/** Drafts may target only the current or immediately preceding week, and never a published one. */
export function getSelectableDraftWeeks(now: Date, publishedWeekKeys: string[]): string[] {
  const monday = mondayOf(bangkokDay(now));
  return [monday, monday - 7 * DAY_MS].map(weekKeyOfMonday).filter((key) => !publishedWeekKeys.includes(key));
}

export function computeBangkokCutoff(weekKey: string, now: Date): Date {
  const nextMonday = mondayOfWeekKey(weekKey) + 7 * DAY_MS;
  return bangkokDay(now) >= nextMonday ? new Date(nextMonday - BKK_OFFSET_MS - 1) : new Date(now);
}

export function computeIssueAgeDays(openedAt: string, refDate: Date = new Date()): number {
  return Math.max(0, Math.round((bangkokDay(refDate) - bangkokDay(new Date(openedAt))) / DAY_MS));
}

export function formatThaiWeekRange(weekStart: string, weekEnd: string): string {
  const [sy, sm, sd] = weekStart.split('-').map(Number);
  const [ey, em, ed] = weekEnd.split('-').map(Number);
  const end = `${ed} ${THAI_MONTHS[em - 1]} ${ey}`;
  if (sy !== ey) return `${sd} ${THAI_MONTHS[sm - 1]} ${sy} – ${end}`;
  if (sm !== em) return `${sd} ${THAI_MONTHS[sm - 1]} – ${end}`;
  return `${sd}–${end}`;
}

export function formatBangkokDateTime(value: string | Date): string {
  const d = new Date(new Date(value).getTime() + BKK_OFFSET_MS);
  const time = d.toISOString().slice(11, 16);
  return `${d.getUTCDate()} ${THAI_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${time}`;
}

/** `workspace_settings.weekly_meeting_day` is 0=Sun..6=Sat; the UI takes ISO weekdays, 1=Mon..7=Sun. */
export function toIsoWeekday(dbDay: number | null | undefined): number | undefined {
  return dbDay == null ? undefined : dbDay === 0 ? 7 : dbDay;
}
