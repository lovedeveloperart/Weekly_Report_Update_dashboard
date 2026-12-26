'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { SnapshotStatus } from '@/types/database';

export interface WeekOption {
  week_key: string;
  status: SnapshotStatus;
}

const dot = (status: SnapshotStatus) => (
  <span
    aria-hidden
    className={`size-1.5 shrink-0 rounded-full ${status === 'draft' ? 'bg-warn-dot' : 'bg-ok-dot'}`}
  />
);

/** Weeks arrive newest first: the latest four sit inside a calm segmented bar, older ones in a dropdown. */
export function WeekSelector({ weeks, activeWeekKey }: { weeks: WeekOption[]; activeWeekKey: string | null }) {
  const router = useRouter();
  const recent = weeks.slice(0, 4).reverse();
  const older = weeks.slice(4);

  return (
    <nav aria-label="เลือกสัปดาห์" className="no-print flex flex-wrap items-center gap-2">
      {older.length ? (
        <select
          className="input !min-h-9 !w-auto !rounded-full !px-3.5 !py-1 text-[12.5px]"
          aria-label="ประวัติย้อนหลัง"
          value=""
          onChange={(e) => e.target.value && router.push(`/weekly/${e.target.value}`)}
        >
          <option value="">สัปดาห์ก่อนหน้า…</option>
          {older.map((w) => (
            <option key={w.week_key} value={w.week_key}>
              {w.week_key}{w.status === 'draft' ? ' (Draft)' : ''}
            </option>
          ))}
        </select>
      ) : null}

      <div className="segmented flex-wrap">
        {recent.map((w) => {
          const active = w.week_key === activeWeekKey;
          return (
            <Link
              key={w.week_key}
              href={`/weekly/${w.week_key}`}
              data-active={active ? 'true' : undefined}
              aria-current={active ? 'page' : undefined}
              className="segmented-item font-mono tabular-nums"
            >
              {dot(w.status)}
              <span>{w.week_key.slice(5)}</span>
              {w.status === 'draft' ? (
                <span className="rounded-full bg-warn-bg px-1.5 py-[1px] font-sans text-[10px] font-semibold leading-none text-warn-ink">
                  Draft
                </span>
              ) : null}
            </Link>
          );
        })}
        <span aria-hidden className="mx-0.5 h-4 w-px bg-border-strong/70" />
        <Link
          href="/weekly?mode=live"
          data-active={activeWeekKey === null ? 'true' : undefined}
          aria-current={activeWeekKey === null ? 'page' : undefined}
          className="segmented-item tabular-nums"
        >
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" />
          <span>Live · สัปดาห์นี้</span>
        </Link>
      </div>
    </nav>
  );
}
