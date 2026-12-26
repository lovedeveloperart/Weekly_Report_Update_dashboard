'use client';

import {
  AlertTriangle,
  CalendarRange,
  Images,
  Layers,
  Menu,
  Presentation,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MeetingModeDock } from '@/components/weekly/meeting-mode-dock';
import { MICROCOPY, NAV_LABELS, ROLE_LABELS } from '@/lib/domain/glossary';
import type { ProfileRow, WorkstreamRow } from '@/types/database';
import { useMeetingMode } from './meeting-mode-context';

const HEALTH_DOT = {
  on_track: 'bg-ok-dot',
  at_risk: 'bg-warn-dot',
  blocked: 'bg-crit-dot',
} as const;

function BrandMark() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-accent text-white" aria-hidden>
      <svg width="17" height="17" viewBox="0 0 16 16" fill="none">
        <rect x="2" y="3" width="12" height="2.1" rx="1.05" fill="currentColor" />
        <rect x="2" y="7" width="8.5" height="2.1" rx="1.05" fill="currentColor" opacity="0.82" />
        <rect x="2" y="11" width="5.5" height="2.1" rx="1.05" fill="currentColor" opacity="0.62" />
      </svg>
    </span>
  );
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const roleLabel = ROLE_LABELS[profile.role === 'viewer' ? (profile.viewer_tier ?? 'manager') : profile.role];
  const userInitials = initialsOf(profile.full_name);

  const renderNavItem = (
    nav: { href: string; label: string },
    Icon: LucideIcon,
    options?: { badge?: number },
  ) => {
    const active = pathname === nav.href || pathname.startsWith(`${nav.href}/`);
    const badge = options?.badge ?? 0;

    return (
      <Link
        href={nav.href}
        title={nav.label}
        aria-label={nav.label}
        aria-current={active ? 'page' : undefined}
        className={`relative flex items-center gap-3 rounded-[12px] border px-3 py-2.5 text-[13.5px] leading-[1.45] transition-[background-color,border-color,color,transform] duration-[150ms] ease-[var(--ease-editorial)] active:scale-[0.975] motion-reduce:active:scale-100 lg:justify-center lg:px-0 xl:justify-start xl:px-3 ${
          active
            ? 'border-border-default bg-surface font-semibold text-ink-primary shadow-[var(--shadow-control)]'
            : 'border-transparent text-ink-secondary hover:bg-surface/70 hover:text-ink-primary'
        }`}
      >
        <Icon
          size={18}
          strokeWidth={1.65}
          aria-hidden
          className={`shrink-0 transition-colors duration-[150ms] ${active ? 'text-accent' : 'text-ink-tertiary'}`}
        />
        <span className="min-w-0 flex-1 truncate py-[1px] lg:hidden xl:inline">{nav.label}</span>
        {badge > 0 ? (
          <>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-crit-border bg-crit-bg px-1.5 font-mono text-[11px] font-semibold leading-none tabular-nums text-crit-ink lg:hidden xl:inline-flex">
              {badge}
            </span>
            <span
              aria-hidden
              className="hidden size-2 rounded-full bg-crit-dot lg:absolute lg:right-2.5 lg:top-2.5 lg:block xl:hidden"
            />
          </>
        ) : null}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-canvas lg:flex">
      {meetingMode ? null : (
        <>
          {/* Mobile / Tablet Topbar (< 1024px) */}
          <header className="no-print sticky top-0 z-30 flex h-[var(--topbar-height)] items-center gap-3 border-b border-border-default bg-surface px-4 lg:hidden">
            <button
              type="button"
              className="btn btn-subtle btn-icon"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="cadence-sidebar"
              aria-label={open ? 'ปิดเมนู' : 'เปิดเมนู'}
            >
              {open ? <X size={18} strokeWidth={1.7} aria-hidden /> : <Menu size={18} strokeWidth={1.7} aria-hidden />}
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <BrandMark />
              <span className="truncate text-[16px] font-semibold leading-[1.4] text-ink-primary">
                {workspaceName}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-pill"
              onClick={() => setMeetingMode(true)}
              aria-label={MICROCOPY.meetingMode}
            >
              <Presentation size={14} strokeWidth={1.65} aria-hidden />
              <span className="hidden sm:inline">{MICROCOPY.meetingMode}</span>
            </button>
          </header>

          {/* Desktop Sidebar: 64px icon rail (1024–1279px) / 252px soft rounded rail (>= 1280px) */}
          <nav
            id="cadence-sidebar"
            aria-label="เมนูหลัก"
            className={`no-print w-full shrink-0 flex-col border-b border-border-default bg-rail px-3.5 py-4 transition-[width] duration-[220ms] ease-[var(--ease-fluid)] motion-reduce:transition-none lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[var(--rail-collapsed)] lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-2 lg:py-5 xl:w-[var(--rail-width)] xl:px-4 ${
              open ? 'motion-panel flex' : 'hidden'
            }`}
          >
            {/* Brand Header */}
            <Link
              href="/weekly"
              title={workspaceName}
              className="mb-6 flex items-center gap-3 rounded-[12px] px-1 py-0.5 transition-transform duration-[100ms] active:scale-[0.98] motion-reduce:active:scale-100 lg:justify-center xl:justify-start xl:px-1.5"
            >
              <BrandMark />
              <span className="min-w-0 flex-1 truncate text-[17px] font-semibold leading-[1.35] text-ink-primary lg:hidden xl:block">
                {workspaceName}
              </span>
            </Link>

            {/* Primary Navigation */}
            <div className="space-y-1.5">
              {renderNavItem(NAV_LABELS.weekly, CalendarRange)}
              {renderNavItem(NAV_LABELS.workstreams, Layers)}

              {/* Workstreams quick jump (hidden in 64px icon rail) */}
              {workstreams.length ? (
                <ul className="my-2 ml-3.5 space-y-1 border-l border-border-strong/60 pl-3 lg:hidden xl:block">
                  {workstreams.map((w) => {
                    const wsActive = pathname === `/workstreams/${w.slug}`;
                    return (
                      <li key={w.id}>
                        <Link
                          href={`/workstreams/${w.slug}`}
                          aria-current={wsActive ? 'page' : undefined}
                          className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-[12.5px] leading-[1.45] transition-[background-color,color,transform] duration-[140ms] ease-[var(--ease-editorial)] active:scale-[0.98] motion-reduce:active:scale-100 ${
                            wsActive
                              ? 'bg-surface font-semibold text-accent shadow-[var(--shadow-control)]'
                              : 'text-ink-secondary hover:bg-surface/65 hover:text-ink-primary'
                          }`}
                        >
                          <span
                            className={`size-2 shrink-0 rounded-full ${HEALTH_DOT[w.health]}`}
                            title={w.health}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 truncate py-[1px]">{w.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {renderNavItem(NAV_LABELS.deliverables, Images)}
              {renderNavItem(NAV_LABELS.blockers, AlertTriangle, { badge: openBlockerCount })}
            </div>

            {/* Utility Footer */}
            <div className="mt-auto space-y-2 border-t border-border-default pt-4">
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-3 rounded-[12px] border border-border-default bg-surface px-3 py-2.5 text-[13px] font-medium leading-[1.45] text-ink-primary transition-[background-color,border-color,transform] duration-[140ms] ease-[var(--ease-editorial)] hover:border-border-strong hover:bg-row-hover active:scale-[0.975] motion-reduce:active:scale-100 lg:justify-center lg:px-0 xl:justify-start xl:px-3"
                onClick={() => setMeetingMode(true)}
                title={`${MICROCOPY.meetingMode} (M)`}
                aria-label={MICROCOPY.meetingMode}
              >
                <Presentation size={17} strokeWidth={1.65} aria-hidden className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1 text-left lg:hidden xl:inline">{MICROCOPY.meetingMode}</span>
                <kbd className="kbd lg:hidden xl:inline-flex">M</kbd>
              </button>

              {profile.role === 'admin' ? renderNavItem(NAV_LABELS.settings, Settings) : null}

              <Link
                href="/account"
                title={`${profile.full_name} · ${roleLabel}`}
                aria-label={`${profile.full_name} · ${roleLabel}`}
                className={`mt-1 flex items-center gap-3 rounded-[12px] border px-2.5 py-2 transition-[background-color,border-color,transform] duration-[140ms] ease-[var(--ease-editorial)] active:scale-[0.98] motion-reduce:active:scale-100 lg:justify-center lg:px-0 xl:justify-start xl:px-2.5 ${
                  pathname === '/account'
                    ? 'border-border-default bg-surface shadow-[var(--shadow-control)]'
                    : 'border-transparent hover:bg-surface/70'
                }`}
              >
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-full border border-accent-border bg-accent-tint font-mono text-[11px] font-semibold text-accent"
                >
                  {userInitials}
                </span>
                <span className="min-w-0 flex-1 lg:hidden xl:block">
                  <span className="block truncate text-[13px] font-medium leading-[1.45] text-ink-primary">
                    {profile.full_name}
                  </span>
                  <span className="caption block truncate text-[11.5px] leading-[1.4]">{roleLabel}</span>
                </span>
              </Link>
            </div>
          </nav>
        </>
      )}

      <main
        className={`mx-auto w-full min-w-0 flex-1 px-4 py-6 sm:px-7 lg:px-9 lg:py-8 ${
          meetingMode ? 'max-w-[var(--content-max-meeting)] pb-28' : 'max-w-[var(--content-max)]'
        }`}
      >
        {children}
      </main>
      <MeetingModeDock />
    </div>
  );
}
