'use client';

import { useState } from 'react';
import { cloneCycleAction } from '@/lib/actions/cycles';
import { Button } from '@/components/ui/button';
import { ErrorBanner, Field, inputClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';

/** `Q4 2026` -> `Q1 2027`, `Annual 2026` -> `Annual 2027`; '' when the name has no known pattern. */
export function suggestNextCycleName(name: string): string {
  const q = /^Q([1-4])\s+(\d{4})$/.exec(name.trim());
  if (q) return Number(q[1]) === 4 ? `Q1 ${Number(q[2]) + 1}` : `Q${Number(q[1]) + 1} ${q[2]}`;
  const y = /^(.*\D)\s*(\d{4})$/.exec(name.trim());
  if (y) return `${y[1].trim()} ${Number(y[2]) + 1}`;
  return '';
}

export function CloneCycleModal({
  sourceCycle,
  entityCount,
  onClose,
  onCloned,
}: {
  sourceCycle: { id: string; name: string };
  entityCount: number;
  onClose: () => void;
  onCloned: () => void;
}) {
  const [name, setName] = useState(suggestNextCycleName(sourceCycle.name));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await cloneCycleAction({ source_cycle_id: sourceCycle.id, new_name: name, deactivate_source: true });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onCloned();
  }

  return (
    <Modal
      title="เริ่มรอบไตรมาสถัดไป"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={submit} disabled={busy || !name.trim()}>
            ยืนยันเริ่มรอบใหม่
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="ชื่อรอบใหม่" htmlFor="clone-name">
          <input id="clone-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <p className="text-[13px] leading-[1.6] text-ink-secondary">
          คัดลอกรายชื่อ Distributor ทั้ง <span className="font-mono tabular-nums">{entityCount}</span> รายการ พร้อมรหัส Alias ไปรอบใหม่
          โดยรีเซ็ตทุกแถวเป็นขั้นที่ 1 (รอไฟล์ Excel), สถานะรอตรวจ และล้างลิงก์ไฟล์รอบเก่า รอบ &quot;{sourceCycle.name}&quot; จะยังดูย้อนหลังได้
        </p>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
