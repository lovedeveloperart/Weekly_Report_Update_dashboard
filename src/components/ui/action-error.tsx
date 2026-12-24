export function ActionError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="rounded-[6px] border border-crit-border bg-crit-bg px-3 py-1.5 text-[12px] leading-[1.5] text-crit-ink">{message}</p>
  ) : null;
}
