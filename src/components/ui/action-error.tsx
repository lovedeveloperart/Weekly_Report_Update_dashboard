import { AlertCircle } from 'lucide-react';

export function ActionError({ message }: { message: string }) {
  return message ? (
    <p
      role="alert"
      className="motion-error flex items-start gap-2 rounded-[7px] border border-crit-border bg-crit-bg px-3 py-2 text-[12.5px] leading-[1.5] text-crit-ink"
    >
      <AlertCircle size={15} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </p>
  ) : null;
}
