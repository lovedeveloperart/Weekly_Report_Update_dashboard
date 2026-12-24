// One-time creation of the first admin (there is deliberately no public HTTP endpoint for this).
//   BOOTSTRAP_EMAIL=... BOOTSTRAP_PASSWORD=... BOOTSTRAP_NAME=... npm run bootstrap-admin
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function bootstrapInitialAdmin(
  opts: { email: string; password: string; fullName: string },
  client?: SupabaseClient,
): Promise<{ userId: string; created: boolean }> {
  const email = opts.email.trim().toLowerCase();
  const fullName = opts.fullName.trim();
  if (opts.password.length < 12) throw new Error('Password must be at least 12 characters');
  if (!email.includes('@')) throw new Error('A valid email is required');
  if (!fullName) throw new Error('Full name is required');

  const supabase = client ?? (createAdminSupabaseClient() as unknown as SupabaseClient);

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: opts.password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  let userId = data?.user?.id;
  const created = Boolean(userId);
  if (error) {
    const list = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    userId = list.data.users.find((user) => user.email?.toLowerCase() === email)?.id;
    if (!userId) throw new Error(`createUser failed: ${error.message}`);
  }

  const { error: profileError } = await supabase.from('profiles').upsert({
    id: userId!,
    email,
    full_name: fullName,
    role: 'admin',
    viewer_tier: null,
    default_view: 'operational',
    is_active: true,
  });
  if (profileError) throw new Error(`profile upsert failed: ${profileError.message}`);

  return { userId: userId!, created };
}

if (process.argv[1]?.endsWith('bootstrap-admin.ts')) {
  const { BOOTSTRAP_EMAIL, BOOTSTRAP_PASSWORD, BOOTSTRAP_NAME } = process.env;
  bootstrapInitialAdmin({
    email: BOOTSTRAP_EMAIL ?? '',
    password: BOOTSTRAP_PASSWORD ?? '',
    fullName: BOOTSTRAP_NAME ?? '',
  })
    .then((result) => console.log(result.created ? 'Admin created' : 'Existing user promoted to admin', result.userId))
    .catch((error: Error) => {
      console.error(error.message);
      process.exit(1);
    });
}
