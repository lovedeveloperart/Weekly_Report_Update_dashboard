import { notFound } from 'next/navigation';
import { WorkstreamTabs, type WorkstreamTabsProps } from '@/components/workstreams/workstream-tabs';
import { loadRoster } from '@/lib/data/live';
import { requireProfile } from '@/lib/data/session';
import { getBangkokIsoWeek } from '@/lib/domain/iso-week';
import { signRowPaths } from '@/lib/supabase/signed-urls';
import type { WorkstreamRow } from '@/types/database';

export default async function WorkstreamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, profile } = await requireProfile();
  const all = await supabase.from('workstreams').select('*').order('sort_order');
  if (all.error) throw new Error(all.error.message);
  const workstream = all.data.find((w) => w.slug === slug) as unknown as WorkstreamRow | undefined;
  if (!workstream) notFound();
  const id = workstream.id;

  const [milestones, tasks, issues, deliverables, comments, templates, runs, cycles, entities, roster] = await Promise.all([
    supabase.from('milestones').select('*').eq('workstream_id', id).order('sort_order'),
    supabase.from('tasks').select('*').eq('workstream_id', id).order('carry_over_count', { ascending: false }).order('created_at'),
    supabase.from('issues').select('*').eq('workstream_id', id).order('opened_at'),
    supabase.from('deliverables').select('*').eq('workstream_id', id).order('created_at', { ascending: false }).limit(60),
    supabase.from('comments').select('*').eq('target_type', 'workstream').eq('target_id', id).order('created_at'),
    supabase.from('routine_templates').select('*').eq('workstream_id', id).eq('is_active', true).limit(1),
    supabase.from('routine_runs').select('*').eq('workstream_id', id).order('week_key', { ascending: false }).limit(60),
    supabase.from('cycle_definitions').select('*').eq('workstream_id', id).order('sort_order'),
    supabase.from('cycle_entities').select('*').eq('workstream_id', id).order('sort_order'),
    loadRoster(supabase),
  ]);

  const gallery = (deliverables.data ?? []).map((d) => ({
    ...d,
    workstream_name: workstream.name,
    created_by_name: roster.find((m) => m.id === d.created_by)?.full_name ?? null,
  }));

  const props = {
    workstream,
    siblings: all.data.filter((w) => w.status !== 'archived').map((w) => w.slug),
    milestones: milestones.data ?? [],
    tasks: tasks.data ?? [],
    issues: issues.data ?? [],
    deliverables: gallery,
    signedUrls: await signRowPaths(gallery),
    comments: comments.data ?? [],
    template: templates.data?.[0] ?? null,
    runs: runs.data ?? [],
    cycles: cycles.data ?? [],
    entities: entities.data ?? [],
    roster,
    profile: { id: profile.id, role: profile.role, full_name: profile.full_name },
    currentWeekKey: getBangkokIsoWeek().weekKey,
  } as unknown as WorkstreamTabsProps;

  return <WorkstreamTabs key={id} {...props} />;
}
