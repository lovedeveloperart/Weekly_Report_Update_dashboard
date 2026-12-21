import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { requireEnv } from './env';

/**
 * Service-role client. Bypasses RLS: use ONLY after the caller has been authorized with the
 * user-scoped client (admin route guard, signed-URL check). Never import from client code.
 */
export function createAdminSupabaseClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminSupabaseClient() must never run in the browser');
  }
  return createClient<Database>(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
