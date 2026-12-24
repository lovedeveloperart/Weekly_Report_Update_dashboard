import 'server-only';
import type { LiveDiffInput } from '@/lib/domain/live-payload';
import type { createServerSupabaseClient } from '@/lib/supabase/server';
import type { TeamRosterMember } from '@/types/database';

type Client = Awaited<ReturnType<typeof createServerSupabaseClient>>;

export async function loadRoster(supabase: Client): Promise<TeamRosterMember[]> {
  const { data } = await supabase.rpc('get_team_roster');
  return (data ?? []) as TeamRosterMember[];
}

/** Everything the Live view needs. RLS already limits what a viewer receives. */
export async function loadLiveInput(supabase: Client, includeInternal: boolean): Promise<LiveDiffInput> {
  const results = await Promise.all([
    supabase.from('workstreams').select('*').order('sort_order'),
    // Done/resolved rows already captured by a published week are not part of the current delta.
    supabase.from('tasks').select('*').or('status.neq.done,captured_in_snapshot_id.is.null'),
    supabase.from('issues').select('*').or('status.neq.resolved,captured_in_snapshot_id.is.null'),
    supabase.from('milestones').select('*'),
    supabase.from('deliverables').select('*').is('captured_in_snapshot_id', null).order('created_at', { ascending: false }),
    supabase.from('routine_templates').select('*'),
    supabase.from('routine_runs').select('*').order('week_key', { ascending: false }).limit(200),
    supabase.from('cycle_definitions').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('cycle_entities').select('*'),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const [workstreams, tasks, issues, milestones, deliverables, routineTemplates, routineRuns, cycles, cycleEntities] =
    results.map((r) => r.data ?? []);

  return {
    includeInternal,
    workstreams,
    tasks,
    issues,
    milestones,
    deliverables,
    routineTemplates,
    routineRuns,
    cycles,
    cycleEntities,
    roster: await loadRoster(supabase),
  } as unknown as LiveDiffInput;
}
