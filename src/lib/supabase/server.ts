import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@/types/database';
import { requireEnv } from './env';

/**
 * Server Component / Route Handler / Server Action client acting as the signed-in user (RLS applies).
 * Cookie writes from Server Components are ignored; the middleware refreshes the session instead.
 */
export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
          } catch {
            // Called from a Server Component: safe to ignore because middleware refreshes sessions.
          }
        },
      },
    },
  );
}
