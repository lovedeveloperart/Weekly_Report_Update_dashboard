import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { UserRole } from '@/types/database';
import { jsonNoStore } from '@/lib/http';

export type Caller = {
  userId: string;
  role: UserRole;
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
};

/**
 * Resolves the signed-in, active caller with the user-scoped (RLS) client.
 * Returns a ready 401/403 Response when the caller is missing, inactive, or lacks one of `roles`.
 */
export async function requireCaller(roles?: UserRole[]): Promise<Caller | Response> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return jsonNoStore({ error: 'unauthorized' }, 401);

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', data.user.id)
    .maybeSingle();
  if (!profile || !profile.is_active) return jsonNoStore({ error: 'forbidden' }, 403);

  const role = profile.role as UserRole;
  if (roles && !roles.includes(role)) return jsonNoStore({ error: 'forbidden' }, 403);
  return { userId: data.user.id, role, supabase };
}

export const requireActiveAdmin = () => requireCaller(['admin']);
