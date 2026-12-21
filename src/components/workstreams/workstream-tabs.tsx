'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Settings2 } from 'lucide-react';
import type { WorkstreamHealth, WorkstreamStatus } from '@/types/database';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';
import { WorkstreamSettingsModal, type EditableWorkstream } from './workstream-settings-modal';

export interface WorkstreamTab {
  key: string;
  label: string;
  count?: number;
  content: ReactNode;
}

/**
 * Workstream detail header + tabs (§5.3A). Tabs come from enabled_modules. In Meeting Mode, ←/→ switch
 * tabs and Shift+←/→ move to the previous/next workstream; editing controls are removed.
 */
export function WorkstreamTabs({
  workstream,
  ownerName,
  tabs,
  canEdit,
  isAdmin,
  neighbours,
}: {
  workstream: EditableWorkstream & { slug: string; health: WorkstreamHealth; status: WorkstreamStatus };
  ownerName: string | null;
  tabs: WorkstreamTab[];
  canEdit: boolean;
  isAdmin: boolean;
  neighbours: { prev: string | null; next: string | null };
}) {
  const router = useRouter();
  const { meetingMode } = useMeetingMode();
  const [active, setActive] = useState(tabs[0]?.key);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!meetingMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) {
        const target = dir > 0 ? neighbours.next : neighbours.prev;
        if (target) router.push(`/workstreams/${target}`);
        return;
      }
      setActive((cur) => {
        const i = tabs.findIndex((t) => t.key === cur);
        return tabs[(i + dir + tabs.length) % tabs.length].key;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [meetingMode, tabs, neighbours, router]);

  return (
    <div className="flex flex-col">
      <header className="border-b border-border-default bg-surface">
        <div className="mx-auto max-w-[var(--content-max)] px-6 pt-4 lg:px-8">
          <nav aria-label="breadcrumb" className="text-[12px] leading-[1.45] text-ink-tertiary">
            <Link href="/workstreams" className="hover:text-ink-primary hover:underline">
              Workstreams
            </Link>{' '}
            / {workstream.name}
          </nav>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-[22px] font-semibold leading-[1.35] text-ink-primary [.meeting-mode_&]:text-[28px]">{workstream.name}</h1>
            <StatusPill domain="health" value={workstream.health} />
            <StatusPill domain="workstreamStatus" value={workstream.status} />
            {ownerName ? <span className="text-[12.5px] text-ink-tertiary">Owner: {ownerName}</span> : null}
            <div className="ml-auto flex items-center gap-2">
              {workstream.primary_link ? (
                <a
                  href={workstream.primary_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-border-default px-2.5 text-[13px] font-medium text-accent hover:bg-row-hover"
                >
                  เปิด Dashboard <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
                </a>
              ) : null}
              {canEdit && !meetingMode ? (
                <Button size="sm" onClick={() => setEditing(true)}>
                  <Settings2 size={14} strokeWidth={1.5} aria-hidden="true" /> ตั้งค่า
                </Button>
              ) : null}
            </div>
          </div>
          <div role="tablist" aria-label="ส่วนของ Workstream" className="mt-3 flex gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                type="button"
                id={`tab-${t.key}`}
                aria-selected={active === t.key}
                aria-controls={`panel-${t.key}`}
                onClick={() => setActive(t.key)}
                className={cx(
                  'whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-[13.5px] leading-[1.45] transition-colors duration-[120ms]',
                  active === t.key ? 'border-accent font-semibold text-accent' : 'border-transparent text-ink-secondary hover:text-ink-primary',
                )}
              >
                {t.label}
                {t.count !== undefined ? <span className="ml-1 font-mono text-[12px] tabular-nums text-ink-tertiary">({t.count})</span> : null}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[var(--content-max)] px-6 py-6 lg:px-8">
        {tabs.map((t) =>
          t.key === active ? (
            <div key={t.key} role="tabpanel" id={`panel-${t.key}`} aria-labelledby={`tab-${t.key}`}>
              {t.content}
            </div>
          ) : null,
        )}
      </div>
      {editing ? (
        <WorkstreamSettingsModal
          workstream={workstream}
          isAdmin={isAdmin}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            router.refresh();
          }}
          onArchived={() => router.push('/workstreams')}
        />
      ) : null}
    </div>
  );
}
