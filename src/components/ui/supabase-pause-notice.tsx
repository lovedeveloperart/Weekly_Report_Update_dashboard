import { DatabaseZap } from 'lucide-react';
import { MICROCOPY } from '@/lib/domain/glossary';

/** Shown instead of a 500 page when the free-tier database is paused after 7 idle days (RF-5). */
export function SupabasePauseNotice() {
  return (
    <div className="mx-auto mt-24 max-w-[520px] rounded-[8px] border border-border-default bg-surface px-8 py-7" role="status">
      <div className="flex items-start gap-3">
        <DatabaseZap size={20} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0 text-warn-ink" />
        <div>
          <h1 className="text-[15px] font-semibold leading-[1.4] text-ink-primary">ฐานข้อมูลพักการทำงานชั่วคราว</h1>
          <p className="mt-1.5 text-[14px] leading-[1.6] text-ink-secondary">{MICROCOPY.supabasePaused}</p>
        </div>
      </div>
    </div>
  );
}
