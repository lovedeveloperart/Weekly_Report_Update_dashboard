'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ActionError } from '@/components/ui/action-error';
import { Modal } from '@/components/ui/modal';
import { updateRoutineTemplateAction } from '@/lib/actions/routines';
import { useAction } from '@/lib/client/use-action';
import type { RoutineTemplateRow } from '@/types/database';

export function RoutineTemplateDrawer({
  template,
  pendingRunId,
  onClose,
}: {
  template: RoutineTemplateRow;
  pendingRunId?: string;
  onClose: () => void;
}) {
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
      <div className="space-y-4">
        <label className="block">
          <span className="label">ชื่อ Routine</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="space-y-2">
          <span className="label !mb-0">รายการขั้นตอน</span>
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={s.id} className="flex items-center gap-1.5">
                <span className="w-5 shrink-0 text-center font-mono text-[12px] tabular-nums text-ink-tertiary">
                  {i + 1}
                </span>
                <input
                  className="input flex-1"
                  aria-label={`ขั้นที่ ${i + 1}`}
                  value={s.title}
                  onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="เลื่อนขึ้น"
                >
                  <ArrowUp size={14} strokeWidth={1.6} aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={i === steps.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="เลื่อนลง"
                >
                  <ArrowDown size={14} strokeWidth={1.6} aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-icon"
                  disabled={steps.length === 1}
                  onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}
                  aria-label="ลบขั้น"
                >
                  <Trash2 size={14} strokeWidth={1.6} aria-hidden />
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSteps([...steps, { id: crypto.randomUUID(), order: 0, title: '', is_required: true }])}
          >
            <Plus size={14} strokeWidth={1.6} aria-hidden />
            เพิ่มขั้นตอน
          </button>
        </div>

        {pendingRunId ? (
          <label className="flex cursor-pointer items-center gap-2 rounded-[7px] border border-border-default bg-subtle/50 px-3 py-2 text-[13px] text-ink-primary">
            <input
              type="checkbox"
              className="accent-[var(--accent-primary)]"
              checked={sync}
              onChange={(e) => setSync(e.target.checked)}
            />
            อัปเดตรอบสัปดาห์นี้ที่ยังไม่ปิดให้ตรงกับขั้นตอนใหม่
          </label>
        ) : null}

        <p className="caption">รอบที่บันทึกแล้วในอดีตจะคงขั้นตอนเดิม</p>
        <ActionError message={error} />

        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>ยกเลิก</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() =>
              run(
                () =>
                  updateRoutineTemplateAction({
                    id: template.id,
                    name,
                    steps: steps.map((s, i) => ({ ...s, order: i + 1 })),
                    syncRunId: sync ? pendingRunId : undefined,
                  }),
                onClose,
              )
            }
          >
            บันทึก
          </button>
        </div>
      </div>
    </Modal>
  );
}
