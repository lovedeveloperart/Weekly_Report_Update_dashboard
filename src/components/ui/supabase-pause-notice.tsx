import { PauseCircle } from 'lucide-react';
import { MICROCOPY } from '@/lib/domain/glossary';

export function SupabasePauseNotice() {
  return (
    <div role="status" className="card mx-auto mt-20 max-w-[480px] p-8 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-border-default bg-subtle text-ink-secondary">
        <PauseCircle size={22} strokeWidth={1.5} aria-hidden />
      </div>
      <p className="mt-4 text-[14px] leading-[1.65] text-ink-primary">{MICROCOPY.supabasePaused}</p>
    </div>
  );
}
