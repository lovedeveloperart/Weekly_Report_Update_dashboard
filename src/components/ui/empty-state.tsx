import { Inbox } from 'lucide-react';

export function EmptyState({
  title,
  hint,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  icon?: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string; 'aria-hidden'?: boolean }>;
}) {
  return (
    <div className="rounded-[18px] border border-dashed border-border-strong bg-surface/75 px-6 py-11 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-border-default bg-subtle text-ink-tertiary">
        <Icon size={20} strokeWidth={1.5} aria-hidden />
      </div>
      <p className="mt-3.5 text-[14.5px] font-medium leading-[1.5] text-ink-primary">{title}</p>
      {hint ? <p className="caption mx-auto mt-1 max-w-[46ch]">{hint}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
