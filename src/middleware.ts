import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@/types/database';
import { buildSecurityHeaders, isNoStoreRoute, isPublicRoute } from '@/lib/security/headers';
import { requireEnv, supabaseHost } from '@/lib/supabase/env';

/**
 * Per request: nonce-based CSP + hardened headers, Supabase session refresh (HttpOnly cookies),
 * login redirect for every non-public route, TOTP step-up (aal2) when a factor is enrolled,
 * and an admin-only guard for /settings (RLS enforces the same rules independently).
 */
export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const { pathname } = request.nextUrl;
  const securityHeaders = buildSecurityHeaders({
    nonce,
    supabaseHost: supabaseHost(),
    isDev: process.env.NODE_ENV === 'development',
    noStore: isNoStoreRoute(pathname),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', securityHeaders['Content-Security-Policy']);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const supabase = createServerClient<Database>(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: requestHeaders } });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // getUser() validates the JWT with Supabase Auth; never trust getSession() alone on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = '';
    const redirect = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return withHeaders(redirect, securityHeaders);
  };

  if (!user && !isPublicRoute(pathname)) {
    if (pathname.startsWith('/api/')) {
      return withHeaders(NextResponse.json({ error: 'unauthorized' }, { status: 401 }), securityHeaders);
    }
    return redirectTo('/login');
  }

  if (user && !isPublicRoute(pathname)) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
      return redirectTo('/login');
    }
  }

  if (user && pathname.startsWith('/settings')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (!profile || !profile.is_active || profile.role !== 'admin') return redirectTo('/weekly');
  }

  return withHeaders(response, securityHeaders);
}

function withHeaders(response: NextResponse, headers: Record<string, string>): NextResponse {
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
}

export const config = {
  // Skip static assets; everything else (pages, API, robots.txt) gets headers and auth checks.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|fonts/).*)'],
};
