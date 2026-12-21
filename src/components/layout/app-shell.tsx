'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { AlertTriangle, CalendarRange, Images, Layers, LogOut, Menu, Settings, X, type LucideIcon } from 'lucide-react';
import { NAV_LABELS, STATUS_LABELS, STATUS_TONES } from '@/lib/domain/glossary';
import type { UserRole, ViewMode, ViewerTier, WorkstreamHealth } from '@/types/database';
import { TONE_DOT, cx } from '@/components/ui/tone';
import { useMeetingMode } from './meeting-mode-context';
import { MeetingHotkeys, MeetingModeServerSync } from './meeting-hotkeys';

export interface ShellProfile {
  full_name: string;
  role: UserRole;
  viewer_tier: ViewerTier | null;
  default_view: ViewMode;
}

export interface ShellWorkstream {
  id: string;
  slug: string;
  name: string;
  health: WorkstreamHealth;
}

const NAV: { key: keyof typeof NAV_LABELS; icon: LucideIcon }[] = [
  { key: 'weekly', icon: CalendarRange },
  { key: 'workstreams', icon: Layers },
  { key: 'deliverables', icon: Images },
  { key: 'blockers', icon: AlertTriangle },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavItem({ href, label, icon: Icon, active, badge }: { href: string; label: string; icon: LucideIcon; active: boolean; badge?: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'flex items-center gap-2.5 rounded-[6px] border px-2.5 py-1.5 text-[13px] leading-[1.45] transition-colors duration-[120ms]',
        active
          ? 'border-border-default bg-surface font-semibold text-accent'
          : 'border-transparent text-ink-secondary hover:bg-row-hover hover:text-ink-primary',
      )}
    >
      <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
      <span className="min-w-0 flex-1 truncate py-[2px] leading-[1.45]">{label}</span>
      {badge ? (
        <span className="rounded-[4px] bg-crit-bg px-1.5 font-mono text-[11px] font-medium tabular-nums text-crit-ink">{badge}</span>
      ) : null}
    </Link>
  );
}

/** Client-side sign-out (a native form POST would be subject to CSP form-action rules). */
function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      title="ออกจากระบบ"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await createBrowserSupabaseClient().auth.signOut();
        router.replace('/login?reason=signed_out');
        router.refresh();
      }}
      className="grid size-8 place-items-center rounded-[6px] text-ink-secondary hover:bg-row-hover hover:text-ink-primary"
    >
      <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
      <span className="sr-only">ออกจากระบบ</span>
    </button>
  );
}

function Rail({
  profile,
  workstreams,
  workspaceName,
  openBlockerCount,
  pathname,
}: {
  profile: ShellProfile;
  workstreams: ShellWorkstream[];
  workspaceName: string;
  openBlockerCount: number;
  pathname: string;
}) {
  const roleLabel =
    profile.role === 'viewer' && profile.viewer_tier ? STATUS_LABELS.viewerTier[profile.viewer_tier] : STATUS_LABELS.role[profile.role];
  const initials = profile.full_name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <nav aria-label="เมนูหลัก" className="flex h-full flex-col gap-5 px-3 py-4">
      <div className="px-2.5">
        <p className="text-[15px] font-semibold leading-[1.35] text-ink-primary">{workspaceName}</p>
        <p className="text-[12px] leading-[1.45] text-ink-tertiary">Internal Tracker</p>
      </div>

      <div className="flex flex-col gap-0.5">
        <p className="eyebrow-en px-2.5 pb-1">Primary</p>
        {NAV.map(({ key, icon }) => (
          <div key={key}>
            <NavItem
              href={NAV_LABELS[key].href}
              label={NAV_LABELS[key].label}
              icon={icon}
              active={isActive(pathname, NAV_LABELS[key].href)}
              badge={key === 'blockers' ? openBlockerCount : undefined}
            />
            {key === 'workstreams' && workstreams.length > 0 ? (
              <ul className="mb-1 ml-[26px] mt-0.5 flex flex-col">
                {workstreams.map((w) => {
                  const href = `/workstreams/${w.slug}`;
                  return (
                    <li key={w.id}>
                      <Link
                        href={href}
                        aria-current={isActive(pathname, href) ? 'page' : undefined}
                        className={cx(
                          'flex items-center gap-2 rounded-[6px] px-2 py-1 text-[12.5px] leading-[1.45]',
                          isActive(pathname, href) ? 'font-semibold text-accent' : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate py-[2px] leading-[1.45]">{w.name}</span>
                        <span
                          title={STATUS_LABELS.health[w.health]}
                          className={cx('size-1.5 shrink-0 rounded-full', TONE_DOT[STATUS_TONES.health[w.health]])}
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ))}
      </div>

      {profile.role === 'admin' ? (
        <div className="border-t border-border-default pt-3">
          <NavItem
            href={NAV_LABELS.settings.href}
            label={NAV_LABELS.settings.label}
            icon={Settings}
            active={isActive(pathname, NAV_LABELS.settings.href)}
          />
        </div>
      ) : null}

      <div className="mt-auto flex items-center gap-2.5 border-t border-border-default px-1 pt-3">
        <Link href="/account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[6px] px-1.5 py-1 hover:bg-row-hover">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-tint font-mono text-[11px] font-semibold text-accent">
            {initials}
          </span>
          <span className="min-w-0">
            <span className="block truncate py-[2px] text-[13px] font-medium leading-[1.45] text-ink-primary">{profile.full_name}</span>
            <span className="block truncate text-[12px] leading-[1.45] text-ink-tertiary">
              {roleLabel}
            </span>
          </span>
        </Link>
        <SignOutButton />
      </div>
    </nav>
  );
}

/**
 * Authenticated application frame (§4.1): 236px stone rail on desktop, slide-over drawer below 1024px.
 * In Meeting Mode the rail and drawer are unmounted entirely, not hidden with CSS.
 */
export function AppShell({
  profile,
  workstreams,
  workspaceName,
  openBlockerCount,
  children,
}: {
  profile: ShellProfile;
  workstreams: ShellWorkstream[];
  workspaceName: string;
  openBlockerCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { meetingMode } = useMeetingMode();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const railProps = { profile, workstreams, workspaceName, openBlockerCount, pathname };

  const presentation = (
    <>
      <MeetingHotkeys />
      <MeetingModeServerSync />
    </>
  );

  // Hotkeys and the server-veil sync stay mounted at one stable position; remounting them on each
  // Meeting Mode flip would make the sync treat every change as its first render.
  if (meetingMode) {
    return (
      <>
        {presentation}
        <main className="min-h-dvh bg-canvas">{children}</main>
      </>
    );
  }

  return (
    <>
    {presentation}
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-[var(--rail-width)_1fr]">
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-border-default bg-subtle lg:block">
        <Rail {...railProps} />
      </aside>

      <div className="flex items-center justify-between border-b border-border-default bg-surface px-4 py-2.5 lg:hidden">
        <p className="text-[15px] font-semibold leading-[1.35]">{workspaceName}</p>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="grid size-9 place-items-center rounded-[6px] text-ink-secondary hover:bg-row-hover"
        >
          <Menu size={18} strokeWidth={1.5} aria-hidden="true" />
          <span className="sr-only">เปิดเมนู</span>
        </button>
      </div>
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="ปิดเมนู"
            className="absolute inset-0 bg-[rgba(23,23,23,0.45)]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[var(--rail-width)] overflow-y-auto border-r border-border-default bg-subtle shadow-[var(--shadow-modal)]">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-2 top-3 grid size-8 place-items-center rounded-[6px] text-ink-secondary hover:bg-row-hover"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
              <span className="sr-only">ปิดเมนู</span>
            </button>
            <Rail {...railProps} />
          </aside>
        </div>
      ) : null}

      <main className="min-w-0">{children}</main>
    </div>
    </>
  );
}
