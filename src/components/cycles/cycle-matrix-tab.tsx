'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, CopyPlus, Eye, EyeOff } from 'lucide-react';
import type { CycleDefinition, CycleEntity, ReconciliationStatus } from '@/types/database';
import { updateCycleEntityAction } from '@/lib/actions/cycles';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { computeCycleSummary, formatCycleReadiness } from '@/lib/domain/cycle-summary';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner, Segmented, compactInputClass } from '@/components/ui/field';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';
import { CloneCycleModal } from './clone-cycle-modal';

type Filter = 'all' | 'mismatch' | 'not_checked';
type MatrixEntity = Pick<
  CycleEntity,
  'id' | 'cycle_id' | 'display_name' | 'alias_code' | 'current_stage_id' | 'reconciliation_status' | 'variance_note'
> &
  Partial<Pick<CycleEntity, 'last_checked_at' | 'checked_by' | 'external_link' | 'visibility' | 'sort_order' | 'due_date'>>;

const BAR_COLOR = (order: number) => (order <= 2 ? '#EAE6DE' : order <= 4 ? '#94A3B8' : order === 5 ? '#476A8F' : '#1E3A5F');
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(iso));

/**
 * Partnership 7-stage cycle matrix (§5.3F). Non-financial by construction: no money column exists in
 * the data or in this view. With aliases masked, display_name is never rendered (text, title, aria).
 */
export function CycleMatrixTab({
  workstreamId,
  cycles,
  entities,
  canEdit,
  names = {},
}: {
  workstreamId: string;
  cycles: Pick<CycleDefinition, 'id' | 'name' | 'is_active' | 'stages'>[];
  entities: MatrixEntity[];
  canEdit: boolean;
  names?: Record<string, string>;
}) {
  const router = useRouter();
  const { meetingMode, maskAliases, toggleMaskAliases } = useMeetingMode();
  const editing = canEdit && !meetingMode;
  const [cycleId, setCycleId] = useState(() => (cycles.find((c) => c.is_active) ?? cycles[0])?.id ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const cycle = cycles.find((c) => c.id === cycleId);
  // Closed cycles are history: read-only even for admin/editor.
  const rowsEditable = editing && Boolean(cycle?.is_active);
  const stages = useMemo(() => [...(cycle?.stages ?? [])].sort((a, b) => a.order - b.order), [cycle]);
  const rows = entities
    .filter((e) => e.cycle_id === cycleId && !(meetingMode && e.visibility === 'team_internal'))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.alias_code.localeCompare(b.alias_code));
  const summary = computeCycleSummary(stages, rows);
  const shown = rows.filter((e) => filter === 'all' || e.reconciliation_status === filter);

  if (!cycle) return <EmptyState title="ยังไม่มีรอบ Cycle สำหรับ Workstream นี้" />;

  const save = (patch: Parameters<typeof updateCycleEntityAction>[0]) =>
    startTransition(async () => {
      setError(null);
      const res = await updateCycleEntityAction(patch);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });

  function changeStage(e: MatrixEntity, stageId: string) {
    const target = stages.find((s) => s.id === stageId);
    if (target && target.order >= 5 && e.reconciliation_status !== 'matched') {
      const status = STATUS_LABELS.reconciliation[e.reconciliation_status as ReconciliationStatus];
      if (!window.confirm(`สถานะ Reconciliation ของรายการนี้ยังเป็น ${status} — ยืนยันการเปลี่ยนขั้นหรือไม่?`)) return;
    }
    save({ id: e.id, current_stage_id: stageId });
  }

  return (
    <div className="flex flex-col gap-4" data-workstream={workstreamId}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[12.5px] leading-[1.45] text-ink-secondary">
          Cycle
          <select className={compactInputClass} value={cycleId} onChange={(e) => setCycleId(e.target.value)}>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.is_active ? '' : ' (ปิดรอบแล้ว)'}
              </option>
            ))}
          </select>
        </label>
        {editing && cycle.is_active ? (
          <Button size="sm" onClick={() => setCloning(true)}>
            <CopyPlus size={15} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.cloneNextQuarter}
          </Button>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Segmented<Filter>
            label="กรองสถานะ"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'ทั้งหมด' },
              { value: 'mismatch', label: 'Mismatch' },
              { value: 'not_checked', label: 'รอตรวจ' },
            ]}
          />
          <Button size="sm" variant={maskAliases ? 'primary' : 'secondary'} onClick={toggleMaskAliases} aria-pressed={maskAliases}>
            {maskAliases ? <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={15} strokeWidth={1.5} aria-hidden="true" />}
            {maskAliases ? MICROCOPY.maskAliasesOn : MICROCOPY.maskAliasesOff}
          </Button>
        </div>
      </div>

      <section className="rounded-[8px] border border-border-default bg-surface px-5 py-4">
        <p className="eyebrow-en">Summary · {cycle.name}</p>
        <p className="mt-1 text-[14px] font-medium leading-[1.5] text-ink-primary tabular-nums">{formatCycleReadiness(summary)}</p>
        <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-inset" aria-hidden="true">
          {summary.stage_counts.map((c) => {
            const st = stages.find((s) => s.id === c.stage_id);
            return c.count ? (
              <span key={c.stage_id} style={{ width: `${(c.count / Math.max(1, summary.total)) * 100}%`, background: BAR_COLOR(st?.order ?? 1) }} />
            ) : null;
          })}
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 text-[12px] leading-[1.45] text-ink-tertiary">
          {summary.stage_counts
            .filter((c) => c.count)
            .map((c) => (
              <span key={c.stage_id}>
                {c.label} <span className="font-mono tabular-nums">{c.count}</span>
              </span>
            ))}
        </p>
      </section>

      {error ? <ErrorBanner>{error}</ErrorBanner> : null}

      <div className="overflow-x-auto rounded-[8px] border border-border-default bg-surface">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-subtle">
            <tr className="h-9 border-b border-border-default text-[11px] font-semibold text-ink-secondary">
              <th className="sticky left-0 bg-subtle px-3.5">Distributor</th>
              <th className="px-3.5">Stage (1–7)</th>
              <th className="px-3.5">Recon Check</th>
              <th className="px-3.5">Checked</th>
              <th className="px-3.5">Note</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => {
              const label = formatCycleEntityLabel(e, maskAliases);
              const stage = stages.find((s) => s.id === e.current_stage_id);
              return (
                <tr key={e.id} className="border-b border-border-subtle align-top hover:bg-row-hover">
                  <td className="sticky left-0 bg-surface px-3.5 py-2.5">
                    <span className={cx('block py-[2px] text-[13px] leading-[1.45] text-ink-primary', maskAliases && 'font-mono tabular-nums')}>
                      {label.primary}
                    </span>
                    {label.secondary ? <span className="block font-mono text-[11px] text-ink-tertiary">{label.secondary}</span> : null}
                    {e.visibility === 'team_internal' ? <StatusPill domain="visibilityBadge" value="team_internal" className="mt-1" /> : null}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex gap-[3px]" aria-hidden="true">
                        {stages.map((s) => (
                          <span
                            key={s.id}
                            className={cx('size-[5px] rounded-full', s.order <= (stage?.order ?? 0) ? 'bg-accent' : 'border border-border-strong')}
                          />
                        ))}
                      </span>
                      {rowsEditable ? (
                        <select
                          aria-label={`ขั้นตอนของ ${e.alias_code}`}
                          className={compactInputClass}
                          value={e.current_stage_id}
                          disabled={pending}
                          onChange={(ev) => changeStage(e, ev.target.value)}
                        >
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.order}. {s.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[13px] leading-[1.45] text-ink-primary">
                          {stage ? `${stage.order}. ${stage.label}` : '—'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5">
                    {rowsEditable ? (
                      <select
                        aria-label={`ผลตรวจของ ${e.alias_code}`}
                        className={compactInputClass}
                        value={e.reconciliation_status}
                        disabled={pending}
                        onChange={(ev) => {
                          const status = ev.target.value as ReconciliationStatus;
                          if (status === 'mismatch' && !e.variance_note?.trim()) {
                            const note = window.prompt('ระบุเฉพาะสาเหตุเชิงคุณภาพ — ห้ามระบุตัวเลขยอดซื้อหรือจำนวนเงินบาท');
                            if (!note?.trim()) return;
                            return save({ id: e.id, reconciliation_status: status, variance_note: note.trim() });
                          }
                          // Mismatch always travels with its note so validation sees it (the note already exists here).
                          save(status === 'mismatch' ? { id: e.id, reconciliation_status: status, variance_note: e.variance_note } : { id: e.id, reconciliation_status: status });
                        }}
                      >
                        {(['not_checked', 'matched', 'mismatch'] as const).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABELS.reconciliation[s]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <StatusPill domain="reconciliation" value={e.reconciliation_status} />
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-[12px] leading-[1.45] text-ink-tertiary">
                    {e.last_checked_at ? (
                      <>
                        <span className="block tabular-nums">{shortDate(e.last_checked_at)}</span>
                        {e.checked_by && names[e.checked_by] ? <span className="block">โดย {names[e.checked_by]}</span> : null}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-start gap-2">
                      {rowsEditable ? (
                        <NoteCell
                          initial={e.variance_note ?? ''}
                          required={e.reconciliation_status === 'mismatch'}
                          onSave={(note) => save({ id: e.id, variance_note: note })}
                          label={e.alias_code}
                        />
                      ) : (
                        <span className="max-w-[36ch] text-[13px] leading-[1.6] text-ink-secondary">{e.variance_note || '—'}</span>
                      )}
                      {e.external_link ? (
                        <a href={e.external_link} target="_blank" rel="noopener noreferrer" aria-label={`เปิดไฟล์ของ ${e.alias_code}`} className="mt-1 text-accent">
                          <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 ? <p className="px-4 py-6 text-center text-[13px] text-ink-tertiary">ไม่มีรายการตามตัวกรอง</p> : null}
      </div>

      {cloning ? (
        <CloneCycleModal
          sourceCycle={cycle}
          entityCount={rows.length}
          onClose={() => setCloning(false)}
          onCloned={() => {
            setCloning(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function NoteCell({ initial, required, onSave, label }: { initial: string; required: boolean; onSave: (v: string) => void; label: string }) {
  const [value, setValue] = useState(initial);
  return (
    <input
      aria-label={`หมายเหตุของ ${label}`}
      placeholder={required ? 'ห้ามระบุจำนวนเงิน/บาท (จำเป็น)' : 'ห้ามระบุจำนวนเงิน/บาท'}
      className={cx(compactInputClass, 'w-full min-w-[200px]', required && !value.trim() && 'border-crit-border')}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        if (value === initial || (required && !value.trim())) return;
        onSave(value.trim());
      }}
    />
  );
}
