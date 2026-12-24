import { NextResponse } from 'next/server';
import { json, requireAdmin } from '@/lib/supabase/admin-guard';

const TABLES = [
  'profiles', 'workspace_settings', 'workstreams', 'weekly_snapshots', 'snapshot_internal_notes',
  'milestones', 'tasks', 'issues', 'deliverables', 'routine_templates', 'routine_runs',
  'cycle_definitions', 'cycle_entities', 'comments', 'action_items',
] as const;
const PAGE = 1000; // PostgREST max_rows

export async function GET() {
  const caller = await requireAdmin();
  if (!caller.ok) return caller.denied;

  const tables: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const order = table === 'snapshot_internal_notes' ? 'snapshot_id' : 'id';
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await caller.supabase.from(table).select('*').order(order).range(from, from + PAGE - 1);
      if (error) return json({ error: `export failed on ${table}` }, 500);
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    tables[table] = rows;
  }

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify({ exported_at: new Date().toISOString(), tables }, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="cadence-backup-${day}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
