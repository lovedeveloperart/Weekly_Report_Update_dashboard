import { AlertCircle, Archive, Check, CheckCircle2, FileEdit, Flag, Lock, Minus, type LucideIcon } from 'lucide-react';
import { STATUS_LABELS, type StatusDomain, type Tone } from '@/lib/domain/glossary';

const TONES: Record<Tone, string> = {
  accent: 'border-accent-border bg-accent-tint text-accent',
  ok: 'border-ok-border bg-ok-bg text-ok-ink',
  warn: 'border-warn-border bg-warn-bg text-warn-ink',
  crit: 'border-crit-border bg-crit-bg text-crit-ink',
  neutral: 'border-neutral-border bg-neutral-bg text-neutral-ink',
  muted: 'border-border-default bg-canvas text-ink-tertiary',
};

const DOT_COLORS: Record<Tone, string> = {
  accent: 'bg-accent',
  ok: 'bg-ok-dot',
  warn: 'bg-warn-dot',
  crit: 'bg-crit-dot',
  neutral: 'bg-neutral-dot',
  muted: 'bg-ink-muted',
};

const ICONS: Record<string, LucideIcon> = {
  'workstream.archived': Archive,
  'milestone.completed': Check,
  'task.done': Check,
  'issue.resolved': Check,
  'routine.completed': Check,
  'routine.completed_with_issues': AlertCircle,
  'routine.skipped': Minus,
  'snapshot.draft': FileEdit,
  'snapshot.published': CheckCircle2,
  'action_item.open': Flag,
  'action_item.done': Check,
};

const PILL = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[12px] font-medium leading-[1.45]';

export function StatusPill({ domain, value }: { domain: StatusDomain; value: string }) {
  const entry = (STATUS_LABELS[domain] as Record<string, { label: string; tone: Tone }>)[value];
  if (!entry) return null;
  const Icon = ICONS[`${domain}.${value}`];
  return (
    <span className={`${PILL} ${TONES[entry.tone]}`}>
      {Icon ? (
        <Icon size={12} strokeWidth={1.75} aria-hidden className="shrink-0" />
      ) : (
        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT_COLORS[entry.tone]}`} />
      )}
      {entry.label}
    </span>
  );
}

export function InternalBadge() {
  return (
    <span className={`${PILL} border-internal-border bg-internal-bg text-internal-ink`}>
      <Lock size={11} strokeWidth={1.75} aria-hidden className="shrink-0" />
      Internal
    </span>
  );
}
