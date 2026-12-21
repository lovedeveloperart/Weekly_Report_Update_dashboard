import { AlertCircle, Archive, Check, CheckCircle2, FileEdit, Flag, Lock, Minus, type LucideIcon } from 'lucide-react';
import { STATUS_LABELS, STATUS_TONES, type Tone } from '@/lib/domain/glossary';
import { TONE_CLASSES, TONE_DOT, cx } from './tone';

export type StatusDomain = keyof typeof STATUS_LABELS;

/** Glyphs that replace the dot for specific states (§3.3); color is never the only signal. */
const ICONS: Partial<Record<StatusDomain, Record<string, LucideIcon>>> = {
  workstreamStatus: { archived: Archive },
  milestone: { completed: Check },
  task: { done: Check },
  issue: { resolved: Check },
  routine: { completed: Check, completed_with_issues: AlertCircle, skipped: Minus },
  snapshot: { draft: FileEdit, published: CheckCircle2 },
  actionItem: { open: Flag, done: Check },
  visibilityBadge: { team_internal: Lock },
};

const NO_DOT: ReadonlySet<StatusDomain> = new Set(['workstreamStatus', 'issueCategory', 'role', 'viewerTier', 'view']);

export function StatusPill({ domain, value, className }: { domain: StatusDomain; value: string; className?: string }) {
  const labels = STATUS_LABELS[domain] as Record<string, string>;
  const label = labels[value] ?? value;
  const tones = (STATUS_TONES as Record<string, Record<string, Tone>>)[domain];
  const tone: Tone = domain === 'visibilityBadge' && value === 'team_internal' ? 'neutral' : (tones?.[value] ?? 'neutral');
  const Icon = ICONS[domain]?.[value];
  const internal = domain === 'visibilityBadge' && value === 'team_internal';

  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 py-[3px] text-[12px] font-medium leading-[1.45]',
        internal ? 'text-internal-ink bg-internal-bg border-internal-border' : TONE_CLASSES[tone],
        className,
      )}
    >
      {Icon ? (
        <Icon size={12} strokeWidth={1.5} aria-hidden="true" />
      ) : NO_DOT.has(domain) ? null : (
        <span aria-hidden="true" className={cx('inline-block size-1.5 shrink-0 rounded-full', TONE_DOT[tone])} />
      )}
      {label}
    </span>
  );
}
