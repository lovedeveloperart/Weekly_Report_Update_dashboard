import Link from 'next/link';
import { cx } from '@/components/ui/tone';

export interface WeekOption {
  week_key: string;
  status: 'draft' | 'published';
}

/** Recent weeks + Live pill (§5.1A). Drafts are only passed in for admin/editor. */
export function WeekSelector({ weeks, selected, liveWeekKey }: { weeks: WeekOption[]; selected: string | 'live'; liveWeekKey: string }) {
  const sorted = [...weeks].sort((a, b) => b.week_key.localeCompare(a.week_key));
  const recent = sorted.slice(0, 4).reverse();
  const older = sorted.slice(4);
  return (
    <nav aria-label="เลือกสัปดาห์" className="flex flex-wrap items-center gap-1">
      {older.length ? (
        <details className="relative">
          <summary className="cursor-pointer list-none rounded-[6px] px-2 py-1 text-[12.5px] text-ink-secondary hover:bg-row-hover">ประวัติย้อนหลัง</summary>
          <ul className="absolute left-0 top-full z-30 mt-1 max-h-72 w-44 overflow-y-auto rounded-[6px] border border-border-default bg-surface py-1 shadow-[var(--shadow-popover)]">
            {older.map((w) => (
              <li key={w.week_key}>
                <Link href={`/weekly/${w.week_key}`} className="block px-3 py-1.5 font-mono text-[12.5px] tabular-nums hover:bg-row-hover">
                  {w.week_key}
                  {w.status === 'draft' ? ' · Draft' : ''}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {recent.map((w) => (
        <Link
          key={w.week_key}
          href={`/weekly/${w.week_key}`}
          aria-current={selected === w.week_key ? 'page' : undefined}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-1 font-mono text-[12.5px] tabular-nums leading-[1.45]',
            selected === w.week_key ? 'border-accent bg-accent text-white' : 'border-border-default text-ink-secondary hover:bg-row-hover',
          )}
        >
          <span className={cx('size-1.5 rounded-full', w.status === 'published' ? 'bg-[var(--status-ok-dot)]' : 'bg-[var(--status-warn-dot)]')} aria-hidden="true" />
          {w.week_key.slice(5)}
          {w.status === 'draft' ? <span className="font-sans text-[11px]">Draft</span> : null}
        </Link>
      ))}
      <span className="mx-1 h-5 w-px bg-border-default" aria-hidden="true" />
      <Link
        href="/weekly?mode=live"
        aria-current={selected === 'live' ? 'page' : undefined}
        className={cx(
          'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-1 text-[12.5px] leading-[1.45]',
          selected === 'live' ? 'border-accent bg-accent text-white' : 'border-border-default text-ink-secondary hover:bg-row-hover',
        )}
      >
        <span className={cx('size-1.5 rounded-full', selected === 'live' ? 'bg-white' : 'bg-accent')} aria-hidden="true" />
        Live · สัปดาห์นี้ <span className="font-mono tabular-nums">{liveWeekKey.slice(5)}</span>
      </Link>
    </nav>
  );
}
