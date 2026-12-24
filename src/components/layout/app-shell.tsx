'use client';

import { AlertTriangle, CalendarRange, Images, Layers, Menu, Presentation, Settings, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MeetingModeDock } from '@/components/weekly/meeting-mode-dock';
import { MICROCOPY, NAV_LABELS, ROLE_LABELS } from '@/lib/domain/glossary';
import type { ProfileRow, WorkstreamRow } from '@/types/database';
import { useMeetingMode } from './meeting-mode-context';

const HEALTH_DOT = { on_track: 'bg-ok-ink', at_risk: 'bg-warn-ink', blocked: 'bg-crit-ink' } as const;

export function AppShell({
  profile,
  workstreams,
  workspaceName,
  openBlockerCount,
  children,
}: {
  profile: Pick<ProfileRow, 'full_name' | 'role' | 'viewer_tier' | 'default_view'>;
  workstreams: Array<Pick<WorkstreamRow, 'id' | 'slug' | 'name' | 'health'>>;
  workspaceName: string;
  openBlockerCount: number;
  children: React.ReactNode;
}) {
  const { meetingMode, setMeetingMode } = useMeetingMode();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const item = (nav: { href: string; label: string }, Icon: LucideIcon, extra?: React.ReactNode) => {
    const active = pathname === nav.href || pathname.startsWith(`${nav.href}/`);
    return (
      <Link
        href={nav.href}
        aria-current={active ? 'page' : undefined}
        className={`flex items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-[13px] leading-[1.45] ${active ? 'border-border-default bg-surface font-semibold text-accent' : 'border-transparent text-ink-secondary hover:bg-surface'}`}
      >
        <Icon size={16} strokeWidth={1.5} aria-hidden />
        <span className="flex-1">{nav.label}</span>
        {extra}
      </Link>
    );
  };

  const roleLabel = ROLE_LABELS[profile.role === 'viewer' ? (profile.viewer_tier ?? 'manager') : profile.role];

  return (
    <div className="min-h-screen lg:flex">
      {meetingMode ? null : (
        <>
          <div className="no-print flex items-center gap-3 border-b border-border-default bg-surface px-4 py-2 lg:hidden">
            <button type="button" className="btn btn-sm" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="เมนู">
              <Menu size={16} strokeWidth={1.5} aria-hidden />
            </button>
            <span className="font-semibold">{workspaceName}</span>
          </div>
          <nav
            aria-label="เมนูหลัก"
            className={`no-print w-full shrink-0 flex-col border-r border-border-default bg-subtle p-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[var(--rail-width)] lg:overflow-y-auto ${open ? 'flex' : 'hidden'}`}
          >
            <p className="px-2.5 pb-4 pt-1 text-[16px] font-semibold leading-[1.45]">{workspaceName}</p>
            <div className="space-y-1">
              {item(NAV_LABELS.weekly, CalendarRange)}
              {item(NAV_LABELS.workstreams, Layers)}
              <ul className="ml-6 space-y-0.5">
                {workstreams.map((w) => (
                  <li key={w.id}>
                    <Link href={`/workstreams/${w.slug}`} className={`flex items-center gap-2 rounded-[6px] px-2 py-1 text-[12px] hover:bg-surface ${pathname === `/workstreams/${w.slug}` ? 'bg-surface font-semibold text-accent' : 'text-ink-secondary'}`}>
                      <span className="flex-1 truncate py-[2px] leading-[1.45]">{w.name}</span>
                      <span className={`size-1.5 shrink-0 rounded-full ${HEALTH_DOT[w.health]}`} title={w.health} />
                    </Link>
                  </li>
                ))}
              </ul>
              {item(NAV_LABELS.deliverables, Images)}
              {item(NAV_LABELS.blockers, AlertTriangle, openBlockerCount > 0 ? <span className="font-mono text-[11px] tabular-nums text-crit-ink">{openBlockerCount}</span> : null)}
            </div>
            <div className="mt-auto space-y-2 border-t border-border-default pt-3">
              <button type="button" className="btn w-full" onClick={() => setMeetingMode(true)} title="คีย์ลัด M">
                <Presentation size={16} strokeWidth={1.5} aria-hidden />
                {MICROCOPY.meetingMode}
              </button>
              {profile.role === 'admin' ? item(NAV_LABELS.settings, Settings) : null}
              <Link href="/account" className="block rounded-[6px] px-2.5 py-1.5 hover:bg-surface">
                <span className="block truncate py-[2px] text-[13px] font-medium leading-[1.45]">{profile.full_name}</span>
                <span className="caption block">{roleLabel}</span>
              </Link>
            </div>
          </nav>
        </>
      )}
      <main className={`mx-auto w-full min-w-0 flex-1 px-4 py-6 lg:px-8 ${meetingMode ? 'max-w-[var(--content-max-meeting)] pb-24' : 'max-w-[var(--content-max)]'}`}>
        {children}
      </main>
      <MeetingModeDock />
    </div>
  );
}
