'use client';

import { CopyPlus, Eye, EyeOff } from 'lucide-react';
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

  const changeStage = (id: string) => {
    const target = stages.find((s) => s.id === id)!;
    if (target.counts_as_ready_for_head && entity.reconciliation_status !== 'matched' &&
        !window.confirm('รายการนี้ยังไม่ Matched ต้องการเลื่อนขั้นต่อหรือไม่')) return;
    run(() => updateCycleEntityAction({ id: entity.id, current_stage_id: id }));
  };
  const changeStatus = (status: ReconciliationStatus) => {
    if (status === 'mismatch' && !note.trim()) return setAskNote(true);
    setAskNote(false);
    run(() => updateCycleEntityAction({ id: entity.id, reconciliation_status: status, ...(status === 'mismatch' ? { variance_note: note } : {}) }));
  };

  return (
    <tr className={entity.visibility === 'team_internal' ? 'internal-row' : ''}>
      <th scope="row" className="!bg-surface sticky left-0 !text-[13px] !font-medium !text-ink-primary">
        <span className="font-mono">{label.primary}</span>
        {label.secondary ? <span className="caption block font-mono">{label.secondary}</span> : null}
        {entity.visibility === 'team_internal' ? <InternalBadge /> : null}
      </th>
      <td>
        <div className="mb-1 flex gap-1" aria-hidden>
          {stages.map((s, i) => <span key={s.id} className={`size-1.5 rounded-full ${i <= position ? 'bg-accent' : 'bg-inset'}`} />)}
        </div>
        {editable ? (
          <select className="input" aria-label={`ขั้นตอนของ ${label.primary}`} value={entity.current_stage_id} disabled={pending} onChange={(e) => changeStage(e.target.value)}>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.order}. {s.label}</option>)}
          </select>
        ) : (
          <span>{stages[position]?.label}</span>
        )}
      </td>
      <td>
        {editable ? (
          <select className="input" aria-label={`Reconciliation ของ ${label.primary}`} value={entity.reconciliation_status} disabled={pending} onChange={(e) => changeStatus(e.target.value as ReconciliationStatus)}>
            {Object.entries(STATUS_LABELS.reconciliation).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
          </select>
        ) : (
          <StatusPill domain="reconciliation" value={entity.reconciliation_status} />
        )}
        <ActionError message={error} />
      </td>
      <td className="min-w-48 leading-[1.65]">
        {editable ? (
          <>
            <input
              className="input"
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
            {askNote ? <p className="text-[12px] text-crit-ink">ระบุเหตุผลก่อน จึงจะบันทึกเป็น Mismatch</p> : null}
          </>
        ) : (
          entity.variance_note
        )}
        {entity.external_link ? <a className="link ml-1" href={entity.external_link} target="_blank" rel="noreferrer">เปิดไฟล์</a> : null}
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {cycles.length > 1 ? (
          <select className="input !w-auto" aria-label="เลือกรอบ" value={cycle.id} onChange={(e) => setSelected(e.target.value)}>
            {cycles.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (ปิดแล้ว)'}</option>)}
          </select>
        ) : <span className="section-title">{cycle.name}</span>}
        <select className="input !w-auto" aria-label="กรองสถานะ" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="all">ทุกสถานะ</option>
          {Object.entries(STATUS_LABELS.reconciliation).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
        </select>
        <button type="button" className="btn btn-sm" onClick={toggleMaskAliases} aria-pressed={maskAliases}>
          {maskAliases ? <EyeOff size={15} strokeWidth={1.5} aria-hidden /> : <Eye size={15} strokeWidth={1.5} aria-hidden />}
          {maskAliases ? MICROCOPY.maskOn : MICROCOPY.maskOff}
        </button>
        {editable && cycle.is_active ? (
          <button type="button" className="btn btn-sm ml-auto" onClick={() => setCloning(true)}><CopyPlus size={15} strokeWidth={1.5} aria-hidden />{MICROCOPY.cloneCycle}</button>
        ) : null}
      </div>
      <p className="caption tabular-nums">
        พร้อมส่ง Head {summary.ready_for_head}/{summary.total} เจ้า · Matched {summary.matched} · Mismatch {summary.mismatch} · รอตรวจ {summary.not_checked}
      </p>
      <div className="flex h-1.5 gap-px overflow-hidden rounded-full bg-inset" aria-hidden>
        {summary.stage_counts.map((s, i) => s.count ? <span key={s.stage_id} className="bg-accent" style={{ flex: s.count, opacity: 0.35 + (0.65 * i) / Math.max(1, stages.length - 1) }} title={`${s.label}: ${s.count}`} /> : null)}
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Distributor</th><th>ขั้นตอน</th><th>Reconciliation</th><th>หมายเหตุ</th></tr></thead>
          <tbody>{rows.map((e) => <Row key={`${e.id}:${e.variance_note}`} entity={e} stages={stages} editable={editable && cycle.is_active} />)}</tbody>
        </table>
      </div>
      {cloning ? <CloneCycleModal cycle={cycle} entityCount={mine.length} onClose={() => setCloning(false)} /> : null}
    </div>
  );
}
