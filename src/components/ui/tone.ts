import type { Tone } from '@/lib/domain/glossary';

/** Ink / fill / border classes per semantic tone (editorial-design-system.md §2.1, §3.3). */
export const TONE_CLASSES: Record<Tone, string> = {
  botanical: 'text-ok-ink bg-ok-bg border-ok-border',
  ochre: 'text-warn-ink bg-warn-bg border-warn-border',
  brick: 'text-crit-ink bg-crit-bg border-crit-border',
  accent: 'text-accent bg-accent-tint border-accent-border',
  neutral: 'text-neutral-ink bg-neutral-bg border-neutral-border',
  muted: 'text-ink-tertiary bg-canvas border-border-default',
};

export const TONE_DOT: Record<Tone, string> = {
  botanical: 'bg-[var(--status-ok-dot)]',
  ochre: 'bg-[var(--status-warn-dot)]',
  brick: 'bg-[var(--status-crit-dot)]',
  accent: 'bg-accent',
  neutral: 'border border-ink-muted bg-transparent',
  muted: 'border border-dashed border-ink-muted bg-transparent',
};

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
