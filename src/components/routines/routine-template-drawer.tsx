'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { RoutineTemplate, RoutineTemplateStep } from '@/types/database';
import { updateRoutineTemplateAction } from '@/lib/actions/routines';
import { Button } from '@/components/ui/button';
import { ErrorBanner, inputClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';

/** Edit checklist steps. Existing runs keep their own frozen copy, so history never changes. */
export function RoutineTemplateDrawer({ template, onClose, onSaved }: { template: RoutineTemplate; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(template.name);
  const [steps, setSteps] = useState<RoutineTemplateStep[]>(() => [...template.steps].sort((a, b) => a.order - b.order));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const move = (i: number, d: -1 | 1) =>
    setSteps((s) => {
      const next = [...s];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });

  async function save() {
    setBusy(true);
    setError(null);
    const used = new Set(steps.map((s) => s.id));
    let n = steps.length + 1;
    const normalized = steps.map((s, i) => {
      let id = s.id;
      if (!id) {
        while (used.has(`step_${n}`)) n++;
        id = `step_${n++}`;
        used.add(id);
      }
      return { id, order: i + 1, title: s.title.trim(), is_required: s.is_required ?? true };
    });
    if (normalized.some((s) => !s.title)) {
      setBusy(false);
      return setError('ทุกขั้นตอนต้องมีชื่อ');
    }
    const res = await updateRoutineTemplateAction({ id: template.id, name: name.trim(), steps: normalized });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title="แก้ไขขั้นตอน Template"
      onClose={onClose}
      width="max-w-[640px]"
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            บันทึก Template
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="rounded-[6px] border border-border-default bg-subtle px-3 py-2 text-[12.5px] leading-[1.55] text-ink-secondary">
          การแก้ขั้นตอนจะมีผลกับสัปดาห์ใหม่เท่านั้น บันทึกย้อนหลังของสัปดาห์ก่อนหน้าจะคงเดิม
        </p>
        <input aria-label="ชื่อ Routine" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        <ol className="flex flex-col gap-2">
          {steps.map((s, i) => (
            <li key={s.id || `new-${i}`} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-right font-mono text-[12px] tabular-nums text-ink-tertiary">{i + 1}.</span>
              <input
                aria-label={`ขั้นตอนที่ ${i + 1}`}
                className={inputClass}
                value={s.title}
                onChange={(e) => setSteps((all) => all.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
              />
              <label className="flex shrink-0 items-center gap-1 text-[12px] leading-[1.45] text-ink-secondary">
                <input
                  type="checkbox"
                  checked={s.is_required ?? true}
                  onChange={(e) => setSteps((all) => all.map((x, j) => (j === i ? { ...x, is_required: e.target.checked } : x)))}
                  className="accent-[var(--accent-primary)]"
                />
                จำเป็น
              </label>
              <Button size="sm" variant="ghost" aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={14} strokeWidth={1.5} aria-hidden="true" />
              </Button>
              <Button size="sm" variant="ghost" aria-label="เลื่อนลง" disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={14} strokeWidth={1.5} aria-hidden="true" />
              </Button>
              <Button size="sm" variant="ghost" aria-label="ลบขั้นตอน" disabled={steps.length === 1} onClick={() => setSteps((all) => all.filter((_, j) => j !== i))}>
                <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ol>
        <Button size="sm" className="self-start" onClick={() => setSteps((s) => [...s, { id: '', order: s.length + 1, title: '', is_required: true }])}>
          <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> เพิ่มขั้นตอน
        </Button>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
