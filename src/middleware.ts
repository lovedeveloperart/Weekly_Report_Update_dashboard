import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { buildSecurityHeaders, isPublicRoute } from '@/lib/security/headers';

const NO_STORE = [/^\/api\//, /^\/auth\//, /^\/login$/, /^\/weekly\/[^/]+\/print$/];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const nonce = btoa(crypto.randomUUID());
  const headers = buildSecurityHeaders({
    nonce,
    supabaseHost: url.startsWith('http://') ? url.replace(/\/$/, '') : new URL(url).host,
    isDev: process.env.NODE_ENV === 'development',
    noStore: NO_STORE.some((pattern) => pattern.test(pathname)),
  });

  // Next.js reads the nonce from the request CSP header and applies it to its own scripts.
  const forward = () => {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', headers['Content-Security-Policy']);
    return NextResponse.next({ request: { headers: requestHeaders } });
  };

  let response = forward();
  const supabase = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = forward();
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const finish = (res: NextResponse) => {
    Object.entries(headers).forEach(([key, value]) => res.headers.set(key, value));
    // A printed brief must never be served from a shared or back-button cache.
    if (pathname.endsWith('/print')) res.headers.set('Cache-Control', 'private, no-store');
    return res;
  };
  const deny = (status: number, redirectTo: string) => {
    const res = pathname.startsWith('/api/')
      ? NextResponse.json({ error: status === 401 ? 'unauthorized' : 'forbidden' }, { status })
      : NextResponse.redirect(new URL(redirectTo, request.url));
    response.cookies.getAll().forEach((cookie) => res.cookies.set(cookie));
    return finish(res);
  };

  // getUser() revalidates the token with Supabase Auth (getSession() would trust the cookie).
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (isPublicRoute(pathname)) return finish(response);
  // Database unreachable (e.g. Free Tier paused): show the resume notice, not a login loop.
  if (authError?.name === 'AuthRetryableFetchError') {
    return finish(NextResponse.rewrite(new URL('/paused', request.url), { status: 503 }));
  }
  if (!user) return deny(401, '/login');

  // A user with a verified TOTP factor must finish the second step before reaching the app.
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') return deny(401, '/login?step=totp');

  if (pathname === '/settings' || pathname.startsWith('/settings/')) {
    const { data: profile } = await supabase.from('profiles').select('role, is_active').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin' || !profile.is_active) return deny(403, '/weekly');
  }

  return finish(response);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
