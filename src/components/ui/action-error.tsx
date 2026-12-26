import { AlertCircle } from 'lucide-react';

export function ActionError({ message }: { message: string }) {
  return message ? (
    <p
      role="alert"
      className="motion-error flex items-start gap-2.5 rounded-[14px] border border-crit-border bg-crit-bg px-4 py-2.5 text-[12.5px] leading-[1.5] text-crit-ink"
    >
      <AlertCircle size={15} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </p>
  ) : null;
}
