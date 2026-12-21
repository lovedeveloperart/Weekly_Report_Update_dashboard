import type { ReactNode } from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';

/** Calm dashed frame (§3.7). Pass `action` only for admin/editor outside Meeting Mode. */
export function EmptyState({
  title,
  helper,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  helper?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[8px] border border-dashed border-border-strong bg-row-hover px-6 py-8 text-center">
      <Icon size={20} strokeWidth={1.5} aria-hidden="true" className="text-ink-muted" />
      <p className="text-[14px] font-medium leading-[1.45] text-ink-primary">{title}</p>
      {helper ? <p className="max-w-[68ch] text-[12px] leading-[1.45] text-ink-tertiary">{helper}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
