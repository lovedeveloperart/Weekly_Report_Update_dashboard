import { requireActiveAdmin } from '@/lib/auth/guards';
import { jsonNoStore } from '@/lib/http';

const TABLES = [
  'workspace_settings',
  'profiles',
  'workstreams',
  'milestones',
  'tasks',
  'issues',
  'deliverables',
  'routine_templates',
  'routine_runs',
  'cycle_definitions',
  'cycle_entities',
  'weekly_snapshots',
  'snapshot_internal_notes',
  'comments',
  'action_items',
] as const;

/** Admin JSON metadata backup of all 15 tables (rows only; no image binaries, no auth secrets). */
export async function GET(): Promise<Response> {
  const caller = await requireActiveAdmin();
  if (caller instanceof Response) return caller;

  const tables: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await caller.supabase.from(table).select('*').range(from, from + 999);
      if (error) return jsonNoStore({ error: 'export_failed', table }, 500);
      rows.push(...data);
      if (data.length < 1000) break;
    }
    tables[table] = rows;
  }

  const exportedAt = new Date().toISOString();
  return jsonNoStore({ format: 'cadence-backup', version: 1, exported_at: exportedAt, tables }, 200, {
    'Content-Disposition': `attachment; filename="cadence-backup-${exportedAt.slice(0, 10)}.json"`,
  });
}
