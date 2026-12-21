/** Reads required Supabase env vars and fails loudly when one is missing. */
export function requireEnv(name: 'NEXT_PUBLIC_SUPABASE_URL' | 'NEXT_PUBLIC_SUPABASE_ANON_KEY' | 'SUPABASE_SERVICE_ROLE_KEY' | 'NEXT_PUBLIC_APP_URL'): string {
  // Static property access so Next.js can inline NEXT_PUBLIC_* values in client bundles.
  const values: Record<typeof name, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  };
  const value = values[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/** Host part of the Supabase URL, e.g. `projref.supabase.co` or `127.0.0.1:54321`. */
export function supabaseHost(): string {
  return new URL(requireEnv('NEXT_PUBLIC_SUPABASE_URL')).host;
}
