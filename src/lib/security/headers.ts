const PUBLIC_ROUTES = new Set(['/login', '/auth/accept-invite', '/robots.txt']);

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.has(pathname);
}

export interface SecurityHeaderOptions {
  nonce: string;
  /** Supabase host (`ref.supabase.co`), or a full origin for the local stack (`http://127.0.0.1:54321`). */
  supabaseHost: string;
  isDev: boolean;
  noStore?: boolean;
}

export function buildSecurityHeaders({
  nonce,
  supabaseHost,
  isDev,
  noStore = false,
}: SecurityHeaderOptions): Record<string, string> {
  const origin = supabaseHost.includes('://') ? supabaseHost : `https://${supabaseHost}`;
  const socket = origin.replace(/^http/, 'ws');
  const insecureLocal = origin.startsWith('http://');

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${origin}`,
    "font-src 'self'",
    `connect-src 'self' ${origin} ${socket}${isDev ? ' ws:' : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev || insecureLocal ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  return {
    'Content-Security-Policy': csp,
    'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    ...(noStore ? { 'Cache-Control': 'private, no-store' } : {}),
  };
}
