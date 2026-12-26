'use client';

import { ArrowUpRight, CopyPlus, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useMeetingMode } from '@/components/layout/meeting-mode-context';
import { ActionError } from '@/components/ui/action-error';
import { EmptyState } from '@/components/ui/empty-state';
import { InternalBadge, StatusPill } from '@/components/ui/status-pill';
import { updateCycleEntityAction } from '@/lib/actions/cycles';
import { useAction } from '@/lib/client/use-action';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { computeCycleSummary } from '@/lib/domain/cycle-summary';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import type { CycleStage, ReconciliationStatus, Visibility } from '@/types/database';
import { CloneCycleModal } from './clone-cycle-modal';

export interface MatrixCycle {
  id: string;
  name: string;
  is_active: boolean;
  stages: CycleStage[];
}

export interface MatrixEntity {
  id: string;
  cycle_id: string;
  display_name: string;
  alias_code: string;
  current_stage_id: string;
  reconciliation_status: ReconciliationStatus;
  variance_note: string | null;
  external_link?: string | null;
  visibility?: Visibility;
}

function Row({ entity, stages, editable }: { entity: MatrixEntity; stages: CycleStage[]; editable: boolean }) {
  const { maskAliases } = useMeetingMode();
  const { run, error, pending } = useAction();
  const [note, setNote] = useState(entity.variance_note ?? '');
  const [askNote, setAskNote] = useState(false);
  const label = formatCycleEntityLabel(entity, maskAliases);
  const position = stages.findIndex((s) => s.id === entity.current_stage_id);
  const isInternal = entity.visibility === 'team_internal';

  const changeStage = (id: string) => {
    const target = stages.find((s) => s.id === id)!;
    if (
      target.counts_as_ready_for_head &&
      entity.reconciliation_status !== 'matched' &&
      !window.confirm('รายการนี้ยังไม่ Matched ต้องการเลื่อนขั้นต่อหรือไม่')
    ) {
      return;
    }
    run(() => updateCycleEntityAction({ id: entity.id, current_stage_id: id }));
  };

  const changeStatus = (status: ReconciliationStatus) => {
    if (status === 'mismatch' && !note.trim()) return setAskNote(true);
    setAskNote(false);
    run(() =>
      updateCycleEntityAction({
        id: entity.id,
        reconciliation_status: status,
        ...(status === 'mismatch' ? { variance_note: note } : {}),
      }),
    );
  };

  return (
    <tr className={isInternal ? 'internal-row' : ''}>
      <th
        scope="row"
        className={`sticky left-0 z-[1] border-r border-border-subtle !text-[13px] !font-medium !text-ink-primary ${
          isInternal ? '!bg-internal-bg' : '!bg-surface'
        }`}
      >
        <div className="space-y-1">
          <span className="block font-mono font-semibold">{label.primary}</span>
          {label.secondary ? <span className="caption block font-mono font-normal">{label.secondary}</span> : null}
          {isInternal ? <InternalBadge /> : null}
        </div>
      </th>
      <td className="min-w-48">
        <div className="mb-2 flex gap-1" aria-hidden>
          {stages.map((s, i) => (
            <span
              key={s.id}
              className={`h-1.5 flex-1 rounded-full ${i <= position ? 'bg-accent' : 'bg-inset'}`}
              title={s.label}
            />
          ))}
        </div>
        {editable ? (
          <select
            className="input !min-h-8 !py-1 text-[12.5px]"
            aria-label={`ขั้นตอนของ ${label.primary}`}
            value={entity.current_stage_id}
            disabled={pending}
            onChange={(e) => changeStage(e.target.value)}
          >
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.order}. {s.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-ink-secondary">{stages[position]?.label}</span>
        )}
      </td>
      <td className="min-w-36">
        {editable ? (
          <select
            className="input !min-h-8 !py-1 text-[12.5px]"
            aria-label={`Reconciliation ของ ${label.primary}`}
            value={entity.reconciliation_status}
            disabled={pending}
            onChange={(e) => changeStatus(e.target.value as ReconciliationStatus)}
          >
            {Object.entries(STATUS_LABELS.reconciliation).map(([value, s]) => (
              <option key={value} value={value}>{s.label}</option>
            ))}
          </select>
        ) : (
          <StatusPill domain="reconciliation" value={entity.reconciliation_status} />
        )}
        <div className="mt-1"><ActionError message={error} /></div>
      </td>
      <td className="min-w-56 leading-[1.6]">
        {editable ? (
          <div className="space-y-1">
            <input
              className={`input !min-h-8 !py-1 text-[12.5px] ${askNote ? 'border-crit-ink' : ''}`}
              aria-label={`หมายเหตุของ ${label.primary}`}
              placeholder="ห้ามระบุจำนวนเงิน/บาท"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => {
                if (askNote && note.trim()) changeStatus('mismatch');
                else if (note !== (entity.variance_note ?? '') && (note.trim() || entity.reconciliation_status !== 'mismatch')) {
                  run(() => updateCycleEntityAction({ id: entity.id, variance_note: note.trim() || null }));
                }
              }}
            />
            {askNote ? <p className="text-[11.5px] font-medium text-crit-ink">ระบุเหตุผลก่อน จึงจะบันทึกเป็น Mismatch</p> : null}
          </div>
        ) : (
          <span className="text-ink-secondary">{entity.variance_note || '—'}</span>
        )}
        {entity.external_link ? (
          <a className="link mt-1 inline-flex items-center gap-1 text-[12px]" href={entity.external_link} target="_blank" rel="noreferrer">
            เปิดไฟล์
            <ArrowUpRight size={12} strokeWidth={1.7} aria-hidden />
          </a>
        ) : null}
      </td>
    </tr>
  );
}

export function CycleMatrixTab({
  cycles,
  entities,
  canEdit,
}: {
  workstreamId: string;
  cycles: MatrixCycle[];
  entities: MatrixEntity[];
  canEdit: boolean;
}) {
  const { meetingMode, maskAliases, toggleMaskAliases } = useMeetingMode();
  const [selected, setSelected] = useState(cycles.find((c) => c.is_active)?.id ?? cycles[0]?.id);
  const [filter, setFilter] = useState<'all' | ReconciliationStatus>('all');
  const [cloning, setCloning] = useState(false);
  const cycle = cycles.find((c) => c.id === selected) ?? cycles[0];
  if (!cycle) return <EmptyState title="ยังไม่มีรอบ Cycle" />;

  const editable = canEdit && !meetingMode;
  const stages = [...cycle.stages].sort((a, b) => a.order - b.order);
  const mine = entities.filter((e) => e.cycle_id === cycle.id && !(meetingMode && e.visibility === 'team_internal'));
  const summary = computeCycleSummary(stages, mine);
  const rows = filter === 'all' ? mine : mine.filter((e) => e.reconciliation_status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {cycles.length > 1 ? (
          <select className="input !min-h-8 !w-auto !py-1 text-[12.5px] font-medium" aria-label="เลือกรอบ" value={cycle.id} onChange={(e) => setSelected(e.target.value)}>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}{c.is_active ? '' : ' (ปิดแล้ว)'}
              </option>
            ))}
          </select>
        ) : (
          <span className="section-title mr-1">{cycle.name}</span>
        )}
        <select className="input !min-h-8 !w-auto !py-1 text-[12.5px]" aria-label="กรองสถานะ" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="all">ทุกสถานะ</option>
          {Object.entries(STATUS_LABELS.reconciliation).map(([value, s]) => (
            <option key={value} value={value}>{s.label}</option>
          ))}
        </select>
        <button
          type="button"
          className={`btn btn-sm btn-pill ${maskAliases ? 'border-accent-border bg-accent-tint text-accent' : ''}`}
          onClick={toggleMaskAliases}
          aria-pressed={maskAliases}
        >
          {maskAliases ? <EyeOff size={14} strokeWidth={1.65} aria-hidden /> : <Eye size={14} strokeWidth={1.65} aria-hidden />}
          {maskAliases ? MICROCOPY.maskOn : MICROCOPY.maskOff}
        </button>
        {editable && cycle.is_active ? (
          <button type="button" className="btn btn-sm btn-pill ml-auto" onClick={() => setCloning(true)}>
            <CopyPlus size={14} strokeWidth={1.65} aria-hidden />
            {MICROCOPY.cloneCycle}
          </button>
        ) : null}
      </div>

      {/* Summary Bar (strictly non-financial counts) */}
      <div className="card space-y-2.5 p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] tabular-nums">
          <span className="text-ink-secondary">
            พร้อมส่ง Head <strong className="font-mono text-accent">{summary.ready_for_head}/{summary.total}</strong> เจ้า
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <span aria-hidden className="size-2 rounded-full bg-ok-dot" />
            Matched <strong className="font-mono text-ok-ink">{summary.matched}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <span aria-hidden className="size-2 rounded-full bg-crit-dot" />
            Mismatch <strong className="font-mono text-crit-ink">{summary.mismatch}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <span aria-hidden className="size-2 rounded-full bg-neutral-dot" />
            รอตรวจ <strong className="font-mono text-ink-primary">{summary.not_checked}</strong>
          </span>
        </div>
        <div className="progress-fill flex h-2 gap-0.5 overflow-hidden rounded-full bg-inset" aria-hidden>
          {summary.stage_counts.map((s, i) =>
            s.count ? (
              <span
                key={s.stage_id}
                className="bg-accent first:rounded-l-full last:rounded-r-full"
                style={{ flex: s.count, opacity: 0.3 + (0.7 * i) / Math.max(1, stages.length - 1) }}
                title={`${s.label}: ${s.count}`}
              />
            ) : null,
          )}
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Distributor</th>
              <th>ขั้นตอน</th>
              <th>Reconciliation</th>
              <th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <Row key={`${e.id}:${e.variance_note}`} entity={e} stages={stages} editable={editable && cycle.is_active} />
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="caption py-6 text-center">ไม่พบรายการที่ตรงกับตัวกรอง</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {cloning ? <CloneCycleModal cycle={cycle} entityCount={mine.length} onClose={() => setCloning(false)} /> : null}
    </div>
  );
}
