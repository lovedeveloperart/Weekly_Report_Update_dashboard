/** JSON responses for API routes: never cached by browsers or proxies (blueprint §7.2). */
export function jsonNoStore(body: unknown, status = 200, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', ...extra },
  });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

export function appUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL;
  if (!url) throw new Error('Missing environment variable NEXT_PUBLIC_APP_URL');
  return url.replace(/\/+$/, '');
}

/** App-hosted, anti-prefetch activation link (never the raw Supabase action_link). */
export function activationUrl(hashedToken: string, type: 'invite' | 'recovery'): string {
  const params = new URLSearchParams({ token_hash: hashedToken, type });
  return `${appUrl()}/auth/accept-invite?${params.toString()}`;
}
