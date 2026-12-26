/* eslint-disable @next/next/no-img-element -- private signed URLs must not go through the image optimiser */
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { StatusPill } from '@/components/ui/status-pill';
import { MICROCOPY } from '@/lib/domain/glossary';
import { formatBangkokDateTime, formatThaiWeekRange } from '@/lib/domain/iso-week';
import { resolveFeaturedDeliverables } from '@/lib/domain/snapshot-projection';
import { buildWeeklyDiff } from '@/lib/domain/weekly-diff';
import type { ActionItemRow, SnapshotDeliverable, SnapshotPayloadV1, ViewMode } from '@/types/database';
import { CycleReadinessTable, RoutineLog } from './cadence-detail';
import { cadenceLine } from './workstream-health-grid';

export interface PrintBriefProps {
  workspaceName: string;
  view: ViewMode;
  maskAliases: boolean;
  snapshot: {
    week_key: string;
    week_start: string;
    week_end: string;
    status: 'draft' | 'published' | 'live';
    headline: string;
    featured_deliverable_ids: string[];
    leadership_payload: SnapshotPayloadV1;
  };
  signedUrls: Record<string, string | null>;
  openActionItems: ActionItemRow[];
  exportedAt?: Date;
}

const STATUS = { draft: 'Draft (ยังไม่เผยแพร่)', published: 'Published', live: 'Live (ยังไม่ปิดรอบ)' } as const;

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-2 text-[12pt] font-semibold leading-[1.4] text-ink-primary">{children}</h2>
);

function Figure({ d, signedUrls }: { d: SnapshotDeliverable; signedUrls: Record<string, string | null> }) {
  const image = (path: string, alt: string) =>
    signedUrls[path] ? (
      <img src={signedUrls[path]!} alt={alt} className="max-h-[120mm] w-full rounded-[4px] border border-border-subtle object-contain" />
    ) : (
      <p className="caption">{MICROCOPY.imagePurged}</p>
    );
  return (
    <figure className="print-card card p-3">
      {d.before_image_path && d.image_path ? (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <p className="font-mono text-[8pt] font-semibold text-ink-secondary">BEFORE</p>
            {image(d.before_image_path, `Before: ${d.title}`)}
          </div>
          <div className="space-y-1">
            <p className="font-mono text-[8pt] font-semibold text-ink-secondary">AFTER</p>
            {image(d.image_path, `After: ${d.title}`)}
          </div>
        </div>
      ) : d.image_path ? (
        image(d.image_path, d.title)
      ) : (
        <p className="caption break-all">{d.external_url}</p>
      )}
      <figcaption className="mt-2 space-y-0.5">
        <p className="text-[9.5pt] font-medium text-ink-primary">
          {d.title} <span className="caption font-normal">· {d.workstream_name}</span>
        </p>
        {d.caption ? <p className="caption">{d.caption}</p> : null}
      </figcaption>
    </figure>
  );
}

/** Static A4 landscape brief. The server has already removed everything internal. */
export function PrintBriefLayout({
  workspaceName,
  view,
  maskAliases,
  snapshot,
  signedUrls,
  openActionItems,
  exportedAt = new Date(),
}: PrintBriefProps) {
  const payload = snapshot.leadership_payload;
  const diff = buildWeeklyDiff({ ...payload, cutoff_at: payload.cutoff_at ?? exportedAt.toISOString() });
  const featured =
    snapshot.status === 'live'
      ? payload.deliverables.filter((d) => d.is_featured)
      : resolveFeaturedDeliverables(snapshot);
  const operational = view === 'operational';
  const visuals = operational
    ? [...featured, ...payload.deliverables.filter((d) => !featured.some((f) => f.id === d.id))]
    : featured;
  const limit = <T,>(rows: T[]) => (operational ? rows : rows.slice(0, 6));
  const open = openActionItems.filter((a) => a.status === 'open');

  const column = (
    title: string,
    dotColor: string,
    rows: Array<{ id: string; title: string; workstream_name: string; carry_over_count?: number }>,
  ) => (
    <div className="print-card card overflow-hidden">
      <h3 className="flex items-center justify-between border-b border-border-subtle bg-subtle/70 px-3 py-1.5 text-[9.5pt] font-semibold text-ink-primary">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className={`size-1.5 rounded-full ${dotColor}`} />
          {title}
        </span>
        <span className="font-mono text-[8.5pt] font-medium tabular-nums text-ink-secondary">{rows.length}</span>
      </h3>
      <ul className="divide-y divide-border-subtle px-3 py-1">
        {limit(rows).map((r) => (
          <li key={r.id} className="print-avoid-break py-1.5 text-[9pt] leading-[1.48]">
            <span>{r.title}</span>{' '}
            <CarryOverBadge count={r.carry_over_count ?? 0} />{' '}
            <span className="caption">· {r.workstream_name}</span>
          </li>
        ))}
        {rows.length === 0 ? <li className="caption py-2">ไม่มีรายการ</li> : null}
        {rows.length > limit(rows).length ? (
          <li className="caption py-1.5">และอีก {rows.length - limit(rows).length} รายการ</li>
        ) : null}
      </ul>
    </div>
  );

  return (
    <div className="print-brief-root mx-auto max-w-[269mm] space-y-5 bg-surface p-6 leading-[1.48] text-ink-primary">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border-strong pb-3">
        <div>
          <h1 className="text-[16pt] font-semibold leading-[1.4] text-ink-primary">
            {workspaceName} · Weekly {operational ? 'Operational' : 'Executive'} Brief
          </h1>
          <p className="caption mt-0.5">เอกสารภายใน — ห้ามเผยแพร่ภายนอก · Internal Use Only</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[10pt] font-semibold tabular-nums text-ink-primary">
            {snapshot.week_key} ({formatThaiWeekRange(snapshot.week_start, snapshot.week_end)})
          </p>
          {maskAliases ? <p className="caption">โหมดปกปิดชื่อคู่ค้า (Alias Masked)</p> : null}
        </div>
      </header>

      <section className="print-avoid-break rounded-[6px] border border-accent-border bg-accent-tint/60 px-4 py-3">
        <H>สรุปสาระสำคัญประจำสัปดาห์ (Weekly Headline)</H>
        <p className="text-[11pt] font-medium leading-[1.55] text-ink-primary">
          {snapshot.headline || 'ยังไม่ได้ใส่ Headline'}
        </p>
      </section>

      <section className="print-avoid-break">
        <H>รายการติดตามจากสัปดาห์ก่อน (Open Follow-up Action Items)</H>
        {open.length ? (
          <ul className="space-y-1.5">
            {open.map((a) => (
              <li key={a.id} className="flex items-start gap-2 text-[9.5pt]">
                <span aria-hidden className="mt-1 inline-block size-3 shrink-0 rounded-[2px] border border-border-strong" />
                <span>
                  {a.raised_by_label ? <strong className="font-semibold">{a.raised_by_label} — </strong> : null}
                  {a.title}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="caption">{MICROCOPY.noActionItems}</p>
        )}
      </section>

      <section>
        <H>ภาพรวมความคืบหน้าทุกโปรเจกต์ (Workstreams Health)</H>
        <ul className="grid grid-cols-4 gap-2.5">
          {payload.workstreams.map((w) => (
            <li key={w.id} className="print-card card space-y-1.5 p-2.5">
              <p className="text-[9.5pt] font-semibold leading-[1.4]">{w.name}</p>
              <StatusPill domain="health" value={w.health} />
              <p className="caption tabular-nums">{w.current_phase || '—'} · {w.progress_percent}%</p>
              <p className="caption">{cadenceLine(w)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <H>สรุปความเคลื่อนไหวประจำสัปดาห์ (Weekly Diff: เสร็จแล้ว / ค้างต่อ / ติดขัด)</H>
        <div className="grid grid-cols-3 gap-2.5">
          {column('เสร็จแล้ว', 'bg-ok-dot', diff.completed)}
          {column('ค้างต่อ / กำลังทำ', 'bg-accent', diff.activeTasks)}
          {column('ติดขัด', 'bg-crit-dot', [
            ...diff.blockers,
            ...diff.routineAnomalies.map((r) => ({ id: r.id, title: r.notes || 'Routine มีประเด็น', workstream_name: r.workstream_name })),
          ])}
        </div>
      </section>

      {visuals.length ? (
        <section className="print-page-break">
          <H>ชิ้นงานและภาพความคืบหน้า (Visual Deliverables)</H>
          <div className="grid grid-cols-2 gap-3">
            {visuals.map((d) => <Figure key={d.id} d={d} signedUrls={signedUrls} />)}
          </div>
        </section>
      ) : null}

      {operational ? (
        <div className="print-page-break space-y-5">
          {payload.workstreams.filter((w) => w.cycles?.length).map((w) => (
            <section key={w.id}>
              <H>สถานะรอบ Partner Rebate (Cycle Matrix — Non-Financial)</H>
              {w.cycles.map((c, i) => (
                <CycleReadinessTable key={c.cycle_id ?? i} cycle={c} maskAliases={maskAliases} filterable={false} />
              ))}
            </section>
          ))}
          {payload.workstreams.filter((w) => w.routine_runs?.length).map((w) => (
            <section key={w.id} className="print-avoid-break">
              <H>บันทึกงานประจำสัปดาห์ (Weekly Routine Log) — {w.name}</H>
              <RoutineLog workstream={w} />
            </section>
          ))}
        </div>
      ) : null}

      <footer className="caption flex flex-wrap justify-between gap-2 border-t border-border-default pt-2.5">
        <span>สร้างเอกสารเมื่อ {formatBangkokDateTime(exportedAt)}</span>
        <span>ข้อมูลจาก {STATUS[snapshot.status]}</span>
      </footer>
    </div>
  );
}
