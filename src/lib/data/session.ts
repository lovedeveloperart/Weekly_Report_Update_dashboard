import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { ProfileRow } from '@/types/database';

/** Per-request session. `profile` is null when the account is deactivated or has no profile row. */
export const getSession = cache(async () => {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  const profile = data && data.is_active ? (data as ProfileRow) : null;
  return { supabase, user, profile };
});

export async function requireProfile() {
  const session = await getSession();
  if (!session.profile) redirect('/no-access');
  return { ...session, profile: session.profile, canEdit: session.profile.role !== 'viewer' };
}
