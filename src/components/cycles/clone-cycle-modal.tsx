'use client';

import { useState } from 'react';
import { ActionError } from '@/components/ui/action-error';
import { Modal } from '@/components/ui/modal';
import { cloneCycleAction } from '@/lib/actions/cycles';
import { useAction } from '@/lib/client/use-action';

export function CloneCycleModal({
  cycle,
  entityCount,
  onClose,
}: {
  cycle: { id: string; name: string };
  entityCount: number;
  onClose: () => void;
}) {
  const [name, setName] = useState(() => {
    const match = /^Q([1-4]) (\d{4})$/.exec(cycle.name);
    if (!match) return '';
    const q = Number(match[1]);
    return q === 4 ? `Q1 ${Number(match[2]) + 1}` : `Q${q + 1} ${match[2]}`;
  });
  const { run, error, pending } = useAction();

  return (
    <Modal title="เริ่มรอบไตรมาสถัดไป" onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className="label">ชื่อรอบใหม่</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <p className="rounded-[7px] border border-border-default bg-subtle/60 px-3 py-2 text-[12.5px] leading-[1.55] text-ink-secondary">
          คัดลอกรายชื่อ Distributor ทั้ง {entityCount} รายการ พร้อมรหัส Alias ไปยังรอบ &quot;{name}&quot; โดยรีเซ็ตทุกแถวเป็นขั้นที่ 1 (รอไฟล์ Excel) และสถานะรอตรวจ
        </p>
        <ActionError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>ยกเลิก</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending || !name.trim()}
            onClick={() => run(() => cloneCycleAction(cycle.id, name), onClose)}
          >
            เริ่มรอบใหม่
          </button>
        </div>
      </div>
    </Modal>
  );
}
