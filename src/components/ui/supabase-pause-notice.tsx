import { PauseCircle } from 'lucide-react';
import { MICROCOPY } from '@/lib/domain/glossary';

export function SupabasePauseNotice() {
  return (
    <div role="status" className="card mx-auto mt-16 max-w-[480px] p-8 text-center">
      <PauseCircle size={24} strokeWidth={1.5} aria-hidden className="mx-auto text-ink-secondary" />
      <p className="mt-3 leading-[1.65]">{MICROCOPY.supabasePaused}</p>
    </div>
  );
}
