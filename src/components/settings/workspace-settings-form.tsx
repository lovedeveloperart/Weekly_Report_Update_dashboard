'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import type { WorkspaceSettings } from '@/types/database';
import { updateWorkspaceSettingsAction } from '@/lib/actions/settings';
import { Button } from '@/components/ui/button';
import { EditorialCard } from '@/components/ui/editorial-card';
import { ErrorBanner, Field, inputClass } from '@/components/ui/field';

const DAYS = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];

export function WorkspaceSettingsForm({
  settings,
}: {
  settings: Pick<WorkspaceSettings, 'workspace_name' | 'weekly_meeting_day' | 'default_mask_aliases' | 'viewer_default_landing'>;
}) {
  const router = useRouter();
  const [name, setName] = useState(settings.workspace_name);
  const [day, setDay] = useState(settings.weekly_meeting_day);
  const [mask, setMask] = useState(settings.default_mask_aliases);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      setError(null);
      setSaved(false);
      const res = await updateWorkspaceSettingsAction({ workspace_name: name, weekly_meeting_day: day, default_mask_aliases: mask });
      if (!res.ok) return setError(res.error);
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <EditorialCard eyebrow="Workspace" title="ข้อมูลพื้นที่ทำงาน">
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ชื่อพื้นที่ทำงาน" htmlFor="ws-name">
            <input id="ws-name" className={inputClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="วันประชุมประจำสัปดาห์" htmlFor="ws-day" hint="ใช้แสดงสัญญาณ “พร้อมสรุปสัปดาห์นี้” และเตือนเมื่อเลยกำหนด">
            <select id="ws-day" className={inputClass} value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="flex items-start gap-2 text-[13.5px] leading-[1.55] text-ink-primary">
          <input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} className="mt-1 accent-[var(--accent-primary)]" />
          <span>
            ซ่อนชื่อ Distributor เป็นค่าเริ่มต้น (Alias Mask)
            <span className="block text-[12px] text-ink-tertiary">แนะนำให้เปิดไว้ — Meeting Mode และ PDF จะแสดงเฉพาะรหัส เช่น DIST-01</span>
          </span>
        </label>
        <div className="flex items-start gap-2 rounded-[6px] border border-border-default bg-subtle px-3 py-2.5 text-[12.5px] leading-[1.55] text-ink-secondary">
          <Lock size={14} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            Viewer landing (ล็อกไว้): Latest Published Snapshot + แท็บ Live 1 คลิก — Manager และ Head of Procurement จะเห็นสรุปรอบล่าสุดที่เผยแพร่ก่อนเสมอ
          </span>
        </div>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
        <div className="flex items-center justify-end gap-3">
          {saved ? <span className="text-[12.5px] text-ok-ink">บันทึกแล้ว</span> : null}
          <Button type="submit" variant="primary" disabled={pending}>
            บันทึกการตั้งค่า
          </Button>
        </div>
      </form>
    </EditorialCard>
  );
}
