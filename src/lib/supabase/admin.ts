import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.gen';
import { supabaseUrl } from './env';

/** Service-role client. Bypasses RLS: only call after verifying the caller is an active admin. */
export function createAdminSupabaseClient() {
  if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'test') {
    throw new Error('createAdminSupabaseClient() must never run in the browser');
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error('Missing env SUPABASE_SERVICE_ROLE_KEY');
  return createClient<Database>(supabaseUrl(), serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
