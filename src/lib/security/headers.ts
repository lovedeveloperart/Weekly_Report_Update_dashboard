/**
 * HTTP security headers, CSP and route classification (db-rls-security-blueprint.md §6.1, §7).
 * Pure functions so the middleware stays thin and the rules are unit-tested (T-16).
 */

export type SecurityHeaderOptions = {
  /** Per-request base64 nonce for script-src. */
  nonce: string;
  /** Supabase host, e.g. `projref.supabase.co` or `127.0.0.1:54321` for the local stack. */
  supabaseHost: string;
  isDev: boolean;
  /** Adds `Cache-Control: private, no-store` (API, auth, login and print routes). */
  noStore?: boolean;
};

const PUBLIC_ROUTES = new Set(['/login', '/auth/accept-invite', '/robots.txt']);

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.has(pathname);
}

export function isNoStoreRoute(pathname: string): boolean {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/auth/') ||
    pathname === '/login' ||
    /^\/weekly\/[^/]+\/print\/?$/.test(pathname)
  );
}

function isLocalHost(host: string): boolean {
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
}

export function buildContentSecurityPolicy({ nonce, supabaseHost, isDev }: SecurityHeaderOptions): string {
  const local = isLocalHost(supabaseHost);
  const http = `${local ? 'http' : 'https'}://${supabaseHost}`;
  const ws = `${local ? 'ws' : 'wss'}://${supabaseHost}`;
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${http}`,
    "font-src 'self'",
    `connect-src 'self' ${http} ${ws}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];
  if (!isDev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

export function buildSecurityHeaders(opts: SecurityHeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Security-Policy': buildContentSecurityPolicy(opts),
    'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  };
  if (opts.noStore) headers['Cache-Control'] = 'private, no-store';
  return headers;
}
