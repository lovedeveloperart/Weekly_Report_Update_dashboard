/**
 * One-time initial admin bootstrap (db-rls-security-blueprint.md §6.1 step 2). No public HTTP endpoint.
 *
 * Usage (credentials via env, never CLI args, so they stay out of shell history):
 *   BOOTSTRAP_ADMIN_EMAIL=... BOOTSTRAP_ADMIN_PASSWORD=... BOOTSTRAP_ADMIN_NAME="Project Owner" \
 *     npx tsx --env-file=.env.local scripts/bootstrap-admin.ts
 * Run it BEFORE supabase/seed.sql so seeded workstreams and tasks get this admin as owner.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

export type BootstrapClient = Pick<SupabaseClient<Database>, 'auth' | 'from'>;

export const MIN_PASSWORD_LENGTH = 12;

export async function bootstrapInitialAdmin(
  opts: { email: string; password: string; fullName: string },
  client?: BootstrapClient,
): Promise<{ userId: string; created: boolean }> {
  const email = opts.email.trim().toLowerCase();
  const fullName = opts.fullName.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid admin email is required');
  if (opts.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Admin password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (!fullName) throw new Error('Admin full name is required');

  const supabase = client ?? (await import('@/lib/supabase/admin')).createAdminSupabaseClient();

  let userId: string;
  let created = true;
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: opts.password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) {
    if (error.code !== 'email_exists') throw new Error(`createUser failed: ${error.message}`);
    created = false;
    userId = await findUserIdByEmail(supabase, email);
  } else if (data.user) {
    userId = data.user.id;
  } else {
    throw new Error('createUser returned no user');
  }

  const { error: profileError } = await supabase.from('profiles').upsert(
    {
      id: userId,
      email,
      full_name: fullName,
      role: 'admin',
      viewer_tier: null,
      default_view: 'operational',
      is_active: true,
    },
    { onConflict: 'id' },
  );
  if (profileError) throw new Error(`profile upsert failed: ${profileError.message}`);

  return { userId, created };
}

async function findUserIdByEmail(supabase: BootstrapClient, email: string): Promise<string> {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) break;
  }
  throw new Error(`User ${email} exists in Auth but could not be found`);
}

async function main() {
  const { BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_NAME } = process.env;
  if (!BOOTSTRAP_ADMIN_EMAIL || !BOOTSTRAP_ADMIN_PASSWORD) {
    throw new Error('Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD');
  }
  const res = await bootstrapInitialAdmin({
    email: BOOTSTRAP_ADMIN_EMAIL,
    password: BOOTSTRAP_ADMIN_PASSWORD,
    fullName: BOOTSTRAP_ADMIN_NAME ?? 'Project Owner',
  });
  console.log(res.created ? `Created admin ${res.userId}` : `Admin already existed: ${res.userId} (profile re-asserted)`);
}

if (process.argv[1]?.endsWith('bootstrap-admin.ts')) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
