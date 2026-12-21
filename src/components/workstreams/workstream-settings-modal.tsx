'use client';

import { useState } from 'react';
import type { EnabledModules, Workstream, WorkstreamHealth } from '@/types/database';
import { archiveWorkstreamAction, updateWorkstreamAction } from '@/lib/actions/workstreams';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import { Button } from '@/components/ui/button';
import { ErrorBanner, Field, inputClass, textareaClass } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';

export type EditableWorkstream = Pick<
  Workstream,
  'id' | 'name' | 'description' | 'status' | 'health' | 'current_phase' | 'progress_percent' | 'primary_link' | 'enabled_modules'
>;

const MODULES: { key: keyof EnabledModules; label: string; fixed?: boolean }[] = [
  { key: 'milestones', label: 'Milestones & Tasks', fixed: true },
  { key: 'issues', label: 'Issues & Blockers', fixed: true },
  { key: 'weekly_routine', label: 'Weekly Routine Log' },
  { key: 'cycle_matrix', label: 'Periodic / Cycle Matrix' },
];

/** Edit workstream metadata and per-workstream modules. Archive is admin-only (RLS enforces it too). */
export function WorkstreamSettingsModal({
  workstream,
  isAdmin,
  onClose,
  onSaved,
  onArchived,
}: {
  workstream: EditableWorkstream;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: () => void;
  onArchived: () => void;
}) {
  const [form, setForm] = useState({ ...workstream, primary_link: workstream.primary_link ?? '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setBusy(true);
    setError(null);
    const res = await updateWorkstreamAction({
      id: workstream.id,
      name: form.name,
      description: form.description,
      status: form.status === 'archived' ? undefined : form.status,
      health: form.health,
      current_phase: form.current_phase,
      progress_percent: Number(form.progress_percent),
      primary_link: form.primary_link.trim() || null,
      enabled_modules: form.enabled_modules,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  async function archive() {
    if (!window.confirm(`เก็บถาวร "${workstream.name}"? งานจะไม่ถูกนับค้างในสัปดาห์ถัดไป และสรุปย้อนหลังยังคงแสดงตามเดิม`)) return;
    setBusy(true);
    const res = await archiveWorkstreamAction({ id: workstream.id });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onArchived();
  }

  return (
    <Modal
      title="ตั้งค่า Workstream"
      onClose={onClose}
      width="max-w-[640px]"
      footer={
        <>
          {isAdmin && workstream.status !== 'archived' ? (
            <Button variant="danger" className="mr-auto" onClick={archive} disabled={busy}>
              เก็บถาวร (Archive)
            </Button>
          ) : null}
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" onClick={save} disabled={busy || !form.name.trim()}>
            บันทึก
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="ชื่อ" htmlFor="ws-edit-name">
          <input id="ws-edit-name" className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="คำอธิบาย" htmlFor="ws-edit-desc">
          <textarea id="ws-edit-desc" rows={3} className={textareaClass} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="สถานะ" htmlFor="ws-edit-status">
            <select id="ws-edit-status" className={inputClass} value={form.status} disabled={form.status === 'archived'} onChange={(e) => set('status', e.target.value as typeof form.status)}>
              <option value="active">Active</option>
              <option value="maintenance">Maintenance</option>
              {form.status === 'archived' ? <option value="archived">Archived</option> : null}
            </select>
          </Field>
          <Field label="Health" htmlFor="ws-edit-health">
            <select id="ws-edit-health" className={inputClass} value={form.health} onChange={(e) => set('health', e.target.value as WorkstreamHealth)}>
              {(['on_track', 'at_risk', 'blocked'] as const).map((h) => (
                <option key={h} value={h}>
                  {STATUS_LABELS.health[h]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phase ปัจจุบัน" htmlFor="ws-edit-phase">
            <input id="ws-edit-phase" className={inputClass} value={form.current_phase} onChange={(e) => set('current_phase', e.target.value)} />
          </Field>
          <Field label="ความคืบหน้า (%)" htmlFor="ws-edit-progress">
            <input
              id="ws-edit-progress"
              type="number"
              min={0}
              max={100}
              className={`${inputClass} tabular-nums`}
              value={form.progress_percent}
              onChange={(e) => set('progress_percent', Math.max(0, Math.min(100, Number(e.target.value))))}
            />
          </Field>
        </div>
        <Field label="ลิงก์ Dashboard หลัก (Power BI / SharePoint)" htmlFor="ws-edit-link">
          <input id="ws-edit-link" className={inputClass} placeholder="https://" value={form.primary_link} onChange={(e) => set('primary_link', e.target.value)} />
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-[12.5px] font-medium leading-[1.45] text-ink-secondary">Modules</legend>
          {MODULES.map((m) => (
            <label key={m.key} className="flex items-center gap-2 text-[13px] leading-[1.45]">
              <input
                type="checkbox"
                checked={form.enabled_modules[m.key]}
                disabled={m.fixed}
                onChange={(e) => set('enabled_modules', { ...form.enabled_modules, [m.key]: e.target.checked })}
                className="accent-[var(--accent-primary)]"
              />
              {m.label}
            </label>
          ))}
        </fieldset>
        {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      </div>
    </Modal>
  );
}
