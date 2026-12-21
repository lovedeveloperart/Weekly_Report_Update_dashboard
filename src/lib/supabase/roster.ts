import type { TeamRosterMember } from '@/types/database';
import type { createServerSupabaseClient } from './server';

type Client = Awaited<ReturnType<typeof createServerSupabaseClient>>;

/** Display names for every role (viewers too) without exposing emails: get_team_roster() RPC. */
export async function loadRoster(supabase: Client): Promise<TeamRosterMember[]> {
  const { data } = await supabase.rpc('get_team_roster');
  return (data ?? []) as TeamRosterMember[];
}

export function rosterNames(roster: TeamRosterMember[]): Record<string, string> {
  return Object.fromEntries(roster.map((m) => [m.id, m.full_name]));
}
