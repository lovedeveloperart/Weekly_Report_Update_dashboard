/** Bangkok-time display helpers (Gregorian year, Thai month names). */
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('th-TH-u-ca-gregory', { timeZone: 'Asia/Bangkok', ...opts });

const shortDate = fmt({ day: 'numeric', month: 'short' });
const dateTime = fmt({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** `21 ธ.ค.` */
export const formatShortDate = (iso: string) => shortDate.format(new Date(iso));
/** `21 ธ.ค. 2026 10:30` */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
