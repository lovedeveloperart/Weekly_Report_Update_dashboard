'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ActionError } from '@/components/ui/action-error';
import { Modal } from '@/components/ui/modal';
import { updateRoutineTemplateAction } from '@/lib/actions/routines';
import { useAction } from '@/lib/client/use-action';
import type { RoutineTemplateRow } from '@/types/database';

export function RoutineTemplateDrawer({ template, pendingRunId, onClose }: { template: RoutineTemplateRow; pendingRunId?: string; onClose: () => void }) {
  const [name, setName] = useState(template.name);
  const [steps, setSteps] = useState([...template.steps].sort((a, b) => a.order - b.order));
  const [sync, setSync] = useState(Boolean(pendingRunId));
  const { run, error, pending } = useAction();

  const move = (i: number, delta: number) => {
    const next = [...steps];
    const [step] = next.splice(i, 1);
    next.splice(i + delta, 0, step);
    setSteps(next);
  };

  return (
    <Modal title="แก้ไขขั้นตอน Routine" onClose={onClose}>
      <label><span className="label">ชื่อ Routine</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={s.id} className="flex items-center gap-1">
            <input className="input" aria-label={`ขั้นที่ ${i + 1}`} value={s.title} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} />
            <button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="เลื่อนขึ้น"><ArrowUp size={13} strokeWidth={1.5} aria-hidden /></button>
            <button type="button" className="btn btn-sm" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label="เลื่อนลง"><ArrowDown size={13} strokeWidth={1.5} aria-hidden /></button>
            <button type="button" className="btn btn-sm btn-danger" disabled={steps.length === 1} onClick={() => setSteps(steps.filter((x) => x.id !== s.id))} aria-label="ลบขั้น"><Trash2 size={13} strokeWidth={1.5} aria-hidden /></button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-sm mt-2" onClick={() => setSteps([...steps, { id: crypto.randomUUID(), order: 0, title: '', is_required: true }])}>
        <Plus size={13} strokeWidth={1.5} aria-hidden />เพิ่มขั้นตอน
      </button>
      {pendingRunId ? (
        <label className="mt-3 flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} />
          อัปเดตรอบสัปดาห์นี้ที่ยังไม่ปิดให้ตรงกับขั้นตอนใหม่
        </label>
      ) : null}
      <p className="caption mt-2">รอบที่บันทึกแล้วในอดีตจะคงขั้นตอนเดิม</p>
      <ActionError message={error} />
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>ยกเลิก</button>
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => run(() => updateRoutineTemplateAction({ id: template.id, name, steps: steps.map((s, i) => ({ ...s, order: i + 1 })), syncRunId: sync ? pendingRunId : undefined }), onClose)}>บันทึก</button>
      </div>
    </Modal>
  );
}
