import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/types/database.gen';

// Static `process.env.NEXT_PUBLIC_*` references so Next.js can inline them in the browser bundle.
export function createBrowserSupabaseClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
