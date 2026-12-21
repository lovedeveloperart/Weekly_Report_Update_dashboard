import { AlertCircle, Check, Minus } from 'lucide-react';
import type { SnapshotDeliverable, SnapshotPayloadV1 } from '@/types/database';
import { formatCycleEntityLabel } from '@/lib/domain/alias-mask';
import { formatDateTime } from '@/lib/domain/datetime';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { formatThaiWeekRange } from '@/lib/domain/iso-week';
import { buildDiffFromPayload } from '@/lib/domain/weekly-view';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { StatusPill } from '@/components/ui/status-pill';
import { cx } from '@/components/ui/tone';
import type { BannerItem } from './followup-banner';

export interface PrintMeta {
  weekKey: string;
  weekStart: string;
  weekEnd: string;
  status: 'published' | 'draft' | 'live';
  headline: string | null;
  /** Snapshot featured picks (source of truth); Live uses deliverables.is_featured. */
  featuredIds: string[] | null;
}

const STATUS_LABEL = { published: 'Published', draft: 'Draft (ยังไม่เผยแพร่)', live: 'Live (ยังไม่ปิดรอบสรุป)' } as const;
const H = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <h2 className={cx('mb-2 text-[11pt] font-semibold leading-[1.4] text-ink-primary', className)}>{children}</h2>
);

/**
 * A4-landscape Weekly Brief (editorial-design-system.md §5.5, workflows §3.6). Receives the
 * leadership payload only: internal data never reaches this component. With maskAliases the
 * real distributor names are not rendered anywhere (the page also strips them server-side).
 */
export function PrintBriefLayout({
  workspaceName,
  view,
  maskAliases,
  payload,
  meta,
  signedUrls,
  openActionItems,
  exportedAt,
}: {
  workspaceName: string;
  view: 'executive' | 'operational';
  maskAliases: boolean;
  payload: SnapshotPayloadV1;
  meta: PrintMeta;
  signedUrls: Record<string, string | null>;
  openActionItems: BannerItem[];
  exportedAt: string;
}) {
  const operational = view === 'operational';
  const execDiff = buildDiffFromPayload(payload, 'executive');
  const fullDiff = buildDiffFromPayload(payload, 'operational');
  const byId = new Map(payload.deliverables.map((d) => [d.id, d]));
  const featured: SnapshotDeliverable[] = meta.featuredIds
    ? meta.featuredIds.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []))
    : payload.deliverables.filter((d) => d.is_featured);
  const visuals = operational ? [...featured, ...payload.deliverables.filter((d) => !featured.includes(d))] : featured;

  const img = (path: string | null, alt: string) =>
    path && signedUrls[path] ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={signedUrls[path]!} alt={alt} className="block max-h-[78mm] w-full object-contain" />
    ) : (
      <div className="grid h-[40mm] place-items-center bg-subtle text-[8pt] text-ink-tertiary">{MICROCOPY.imageDeleted}</div>
    );

  return (
    <article className="print-brief-root mx-auto flex max-w-[1180px] flex-col gap-5 bg-white px-6 py-6 text-[9.5pt] leading-[1.48] text-ink-primary">
      {/* Page 1 — summary */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink-primary pb-2">
        <div>
          <p className="text-[15pt] font-semibold leading-[1.35]">
            {workspaceName} · {operational ? 'Weekly Operational Brief' : 'Weekly Executive Brief'}
          </p>
          <p className="text-[8pt] text-ink-secondary">{MICROCOPY.confidentialityTag}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[11pt] font-semibold tabular-nums">
            {meta.weekKey} ({formatThaiWeekRange(meta.weekStart, meta.weekEnd)})
          </p>
          <p className="text-[8pt] text-ink-secondary">
            {STATUS_LABEL[meta.status]}
            {maskAliases ? (
              <>
                {' · '}
                <span>{MICROCOPY.aliasMaskedIndicator}</span>
              </>
            ) : null}
          </p>
        </div>
      </header>

      {openActionItems.length ? (
        <section className="print-avoid-break">
          <H>รายการติดตามจากสัปดาห์ก่อน (Open Follow-up Action Items)</H>
          <ul className="flex flex-col gap-0.5">
            {openActionItems.map((a) => (
              <li key={a.id}>
                <span className="font-medium">{a.raised_by_label}:</span> {a.title}
                <span className="text-ink-tertiary"> {[a.workstream_name, a.origin_week_key ? `จาก ${a.origin_week_key.slice(5)}` : null].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="print-avoid-break border-l-[3px] border-accent pl-3">
        <H className="mb-1">สรุปสาระสำคัญประจำสัปดาห์ (Weekly Headline)</H>
        <p className="text-[13pt] font-medium leading-[1.45]">{meta.headline || 'ข้อมูลความคืบหน้าปัจจุบัน (Live) — ยังไม่ได้เขียนสรุปรอบสัปดาห์'}</p>
      </section>

      <section className="print-avoid-break">
        <H>ภาพรวมความคืบหน้าทุกโปรเจกต์ (Workstreams Health)</H>
        <div className="grid grid-cols-4 gap-2">
          {payload.workstreams.map((w) => {
            const run = w.routine_runs[0];
            const cycle = w.cycles[0];
            return (
              <div key={w.id} className="print-card flex flex-col gap-1 rounded-[4px] border border-border-strong px-2.5 py-2">
                <div className="flex items-start justify-between gap-1">
                  <span className="font-semibold leading-[1.4]">{w.name}</span>
                  <StatusPill domain="health" value={w.health} />
                </div>
                <span className="text-[8pt] text-ink-secondary">
                  {w.current_phase || '—'} · <span className="font-mono tabular-nums">{w.progress_percent}%</span>
                </span>
                <span className="h-1 w-full overflow-hidden rounded-full bg-inset">
                  <span className="block h-full bg-accent" style={{ width: `${w.progress_percent}%` }} />
                </span>
                <span className="text-[8pt] text-ink-secondary">
                  {run
                    ? `Routine ${run.week_key.slice(5)}: ${STATUS_LABELS.routine[run.status]}`
                    : cycle
                      ? `${cycle.name}: Matched ${cycle.summary.matched}/${cycle.summary.total} · Mismatch ${cycle.summary.mismatch} · พร้อมส่ง Head ${cycle.summary.ready_for_head}`
                      : w.open_issues.length
                        ? `Blocker: ${w.open_issues.length} ราย`
                        : w.status === 'maintenance'
                          ? 'Maintenance · Stable'
                          : 'ไม่มีประเด็นค้าง'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <DiffTable title="สรุปความเคลื่อนไหวประจำสัปดาห์ (Weekly Diff: เสร็จแล้ว / ค้างต่อ / ติดขัด)" diff={execDiff} />

      {/* Page 2 — visuals */}
      {visuals.length ? (
        <section className="print-page-break">
          <H>ชิ้นงานและภาพความคืบหน้า (Visual Deliverables)</H>
          <div className="grid grid-cols-2 gap-3">
            {visuals.map((d) => (
              <figure key={d.id} className="print-card print-avoid-break flex flex-col gap-1.5 rounded-[4px] border border-border-strong p-2">
                {d.deliverable_type === 'before_after' ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <span className="mb-0.5 inline-block rounded-[3px] bg-ink-primary px-1 font-mono text-[7pt] text-white">BEFORE</span>
                      {img(d.before_image_path, `${d.title} (Before)`)}
                    </div>
                    <div>
                      <span className="mb-0.5 inline-block rounded-[3px] bg-ink-primary px-1 font-mono text-[7pt] text-white">AFTER</span>
                      {img(d.image_path, `${d.title} (After)`)}
                    </div>
                  </div>
                ) : d.deliverable_type === 'screenshot' ? (
                  img(d.image_path, d.title)
                ) : null}
                <figcaption>
                  <span className="font-semibold">{d.title}</span> <span className="text-ink-tertiary">· {d.workstream_name}</span>
                  {d.caption ? <span className="block text-[8.5pt] text-ink-secondary">{d.caption}</span> : null}
                  {d.external_url ? <span className="block break-all text-[8pt] text-accent">{d.external_url}</span> : null}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {/* Page 3+ — operational appendix */}
      {operational ? (
        <>
          <section className="print-page-break">
            <DiffTable title="ภาคผนวก: รายการเปลี่ยนแปลงทั้งหมด (Full Weekly Diff)" diff={fullDiff} />
          </section>
          {payload.workstreams.flatMap((w) =>
            w.routine_runs.map((r) => (
              <section key={`${w.id}-${r.template_id}`} className="print-avoid-break">
                <H>บันทึกงานประจำสัปดาห์ (Weekly Routine Log) — {w.name}</H>
                <p className="mb-1 text-[8.5pt] text-ink-secondary">
                  {r.template_name} · {STATUS_LABELS.routine[r.status]}
                </p>
                <div className="mb-1.5 flex gap-0.5">
                  {r.history_12w.map((h) => (
                    <span key={h.week_key} title={h.week_key} className="grid size-[14px] place-items-center rounded-[2px] border border-border-strong text-ink-secondary">
                      {h.status === 'completed' ? <Check size={9} strokeWidth={2} aria-label="เรียบร้อย" /> : null}
                      {h.status === 'completed_with_issues' ? <AlertCircle size={9} strokeWidth={2} aria-label="มีประเด็น" /> : null}
                      {h.status === 'skipped' ? <Minus size={9} strokeWidth={2} aria-label="ข้ามรอบ" /> : null}
                    </span>
                  ))}
                </div>
                <ol className="text-[8.5pt]">
                  {[...r.step_states].sort((a, b) => a.order - b.order).map((s) => (
                    <li key={s.step_id}>
                      [{s.checked ? 'x' : ' '}] {s.order}. {s.title}
                    </li>
                  ))}
                </ol>
                {r.notes ? <p className="mt-1 text-[8.5pt] text-ink-secondary">หมายเหตุ: {r.notes}</p> : null}
              </section>
            )),
          )}
          {payload.workstreams.flatMap((w) =>
            w.cycles.map((c) => (
              <section key={`${w.id}-${c.cycle_id}`}>
                <H>สถานะรอบ Partner Rebate (Cycle Matrix — Non-Financial) — {c.name}</H>
                <table className="text-[8.5pt]">
                  <thead>
                    <tr className="border-b border-ink-primary text-left">
                      <th className="py-1 pr-2">Distributor</th>
                      <th className="py-1 pr-2">Stage</th>
                      <th className="py-1 pr-2">Recon</th>
                      <th className="py-1">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.entities.map((e) => {
                      const label = formatCycleEntityLabel(e, maskAliases);
                      return (
                        <tr key={e.id} className="border-b border-border-default align-top">
                          <td className="py-1 pr-2">
                            <span className={maskAliases ? 'font-mono' : ''}>{label.primary}</span>
                            {label.secondary ? <span className="ml-1 font-mono text-[7.5pt] text-ink-tertiary">{label.secondary}</span> : null}
                          </td>
                          <td className="py-1 pr-2">{e.current_stage_label}</td>
                          <td className="py-1 pr-2">{STATUS_LABELS.reconciliation[e.reconciliation_status]}</td>
                          <td className="py-1">{e.variance_note || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            )),
          )}
        </>
      ) : null}

      <footer className="mt-2 border-t border-border-strong pt-1.5 text-[7.5pt] text-ink-tertiary">
        สร้างเอกสารเมื่อ {formatDateTime(exportedAt)} · ข้อมูลจาก {STATUS_LABEL[meta.status]} · {MICROCOPY.confidentialityTag}
      </footer>
    </article>
  );
}

function DiffTable({ title, diff }: { title: string; diff: ReturnType<typeof buildDiffFromPayload> }) {
  // Only individual rows avoid page breaks; the whole section may flow so page 1 is not left half empty.
  return (
    <section>
      <H>{title}</H>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <p className="mb-1 font-semibold">เสร็จแล้ว ({diff.completed.length})</p>
          <ul className="flex flex-col gap-1">
            {diff.completed.map((c) => (
              <li key={`${c.kind}-${c.id}`} className="print-avoid-break">
                {c.title} <span className="text-[8pt] text-ink-tertiary">· {c.workstream_name}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-1 font-semibold">ค้างต่อ / กำลังทำ ({diff.activeTasks.length})</p>
          <ul className="flex flex-col gap-1">
            {diff.activeTasks.map((t) => (
              <li key={t.id} className="print-avoid-break">
                {t.title} <span className="text-[8pt] text-ink-tertiary">· {t.workstream_name}</span> <CarryOverBadge count={t.carry_over_count} />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-1 font-semibold">ติดขัด ({diff.blockers.length + diff.routineAnomalies.length})</p>
          <ul className="flex flex-col gap-1">
            {diff.routineAnomalies.map((r) => (
              <li key={`r-${r.id}`} className="print-avoid-break">
                Routine: {r.notes || 'มีประเด็น'} <span className="text-[8pt] text-ink-tertiary">· {r.workstream_name}</span>
              </li>
            ))}
            {diff.blockers.map((b) => (
              <li key={b.id} className="print-avoid-break">
                {b.title} <span className="text-[8pt] text-ink-tertiary">· {b.workstream_name}</span>
                <span className="block">
                  <BlockerAgePill ageDays={b.age_days} waitingOn={b.waiting_on} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
