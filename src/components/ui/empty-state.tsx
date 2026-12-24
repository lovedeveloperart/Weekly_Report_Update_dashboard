import { Inbox } from 'lucide-react';

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-[8px] border border-dashed border-border-strong bg-row-hover px-6 py-8 text-center">
      <Inbox size={20} strokeWidth={1.5} aria-hidden className="mx-auto text-ink-muted" />
      <p className="mt-2 text-[14px] font-medium leading-[1.5]">{title}</p>
      {hint ? <p className="caption mt-1">{hint}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
