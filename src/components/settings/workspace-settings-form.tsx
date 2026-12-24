'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { ActionError } from '@/components/ui/action-error';
import { EditorialCard } from '@/components/ui/editorial-card';
import { updateWorkspaceSettingsAction } from '@/lib/actions/settings';
import { useAction } from '@/lib/client/use-action';
import type { WorkspaceSettingsRow } from '@/types/database';

const DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

export function WorkspaceSettingsForm({ settings }: { settings: WorkspaceSettingsRow }) {
  const [name, setName] = useState(settings.workspace_name);
  const [day, setDay] = useState(settings.weekly_meeting_day);
  const [mask, setMask] = useState(settings.default_mask_aliases);
  const [saved, setSaved] = useState(false);
  const { run, error, pending } = useAction();
  return (
    <EditorialCard title="Workspace">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          run(() => updateWorkspaceSettingsAction({ workspace_name: name, weekly_meeting_day: day, default_mask_aliases: mask }), () => setSaved(true));
        }}
      >
        <label className="block"><span className="label">ชื่อ Workspace</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="label">วันประชุมประจำสัปดาห์</span>
          <select className="input" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} />ซ่อนชื่อ Distributor (Alias) เป็นค่าเริ่มต้น</label>
        <p className="caption">หน้าแรกของ Viewer (ล็อกไว้): สรุปรอบล่าสุดที่เผยแพร่ + แท็บ Live สัปดาห์นี้</p>
        <ActionError message={error} />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" disabled={pending}>บันทึก</button>
          {saved ? <span role="status" className="caption text-ok-ink">บันทึกแล้ว</span> : null}
          <a className="btn ml-auto" href="/api/admin/export-backup" download><Download size={14} strokeWidth={1.5} aria-hidden />ดาวน์โหลด JSON backup</a>
        </div>
      </form>
    </EditorialCard>
  );
}
