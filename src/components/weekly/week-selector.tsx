'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { SnapshotStatus } from '@/types/database';

export interface WeekOption {
  week_key: string;
  status: SnapshotStatus;
}

const pill = (active: boolean) =>
  `btn btn-sm font-mono tabular-nums ${active ? 'btn-primary' : ''}`;
const dot = (status: SnapshotStatus) => (
  <span aria-hidden className={`size-1.5 rounded-full ${status === 'draft' ? 'bg-warn-ink' : 'bg-ok-ink'}`} />
);

/** Weeks arrive newest first: the latest four are pills, older ones sit in the dropdown. */
export function WeekSelector({ weeks, activeWeekKey }: { weeks: WeekOption[]; activeWeekKey: string | null }) {
  const router = useRouter();
  const recent = weeks.slice(0, 4).reverse();
  const older = weeks.slice(4);
  return (
    <nav aria-label="เลือกสัปดาห์" className="no-print flex flex-wrap items-center gap-1.5">
      {older.length ? (
        <select className="input !w-auto" aria-label="ประวัติย้อนหลัง" value="" onChange={(e) => e.target.value && router.push(`/weekly/${e.target.value}`)}>
          <option value="">ประวัติย้อนหลัง</option>
          {older.map((w) => <option key={w.week_key} value={w.week_key}>{w.week_key}</option>)}
        </select>
      ) : null}
      {recent.map((w) => (
        <Link key={w.week_key} href={`/weekly/${w.week_key}`} className={pill(w.week_key === activeWeekKey)}>
          {dot(w.status)}
          {w.week_key.slice(5)}
          {w.status === 'draft' ? <span className="text-[10px]">Draft</span> : null}
        </Link>
      ))}
      <span aria-hidden className="mx-1 h-5 w-px bg-border-default" />
      <Link href="/weekly?mode=live" className={pill(activeWeekKey === null)}>Live · สัปดาห์นี้</Link>
    </nav>
  );
}
