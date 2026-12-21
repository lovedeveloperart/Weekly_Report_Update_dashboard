import { describe, it, expect } from 'vitest';
import robots from '@/app/robots';
import { buildSecurityHeaders, isPublicRoute, isNoStoreRoute } from '@/lib/security/headers';

describe('Security Headers, Robots & Public Route Allowlist (T-16)', () => {
  it('disallows all crawlers in robots.txt', () => {
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('builds strict production CSP and hardened headers with nonce', () => {
    const h = buildSecurityHeaders({
      nonce: 'abc123',
      supabaseHost: 'projref.supabase.co',
      isDev: false,
      noStore: true,
    });
    expect(h['X-Robots-Tag']).toBe('noindex, nofollow, noarchive, nosnippet');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=(), interest-cohort=()');
    expect(h['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains; preload');
    expect(h['Cache-Control']).toBe('private, no-store');
    expect(h['Content-Security-Policy']).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(h['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(h['Content-Security-Policy']).toContain("img-src 'self' blob: data: https://projref.supabase.co");
    expect(h['Content-Security-Policy']).toContain(
      'connect-src \'self\' https://projref.supabase.co wss://projref.supabase.co',
    );
    expect(h['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(h['Content-Security-Policy']).toContain("object-src 'none'");
  });

  it('allows unsafe-eval only in development and omits Cache-Control unless noStore', () => {
    const h = buildSecurityHeaders({ nonce: 'n', supabaseHost: '127.0.0.1:54321', isDev: true });
    expect(h['Content-Security-Policy']).toContain("'unsafe-eval'");
    expect(h['Content-Security-Policy']).toContain('http://127.0.0.1:54321');
    expect(h['Content-Security-Policy']).not.toContain('upgrade-insecure-requests');
    expect(h['Cache-Control']).toBeUndefined();
  });

  it('permits only /login, /auth/accept-invite, and /robots.txt without auth', () => {
    expect(isPublicRoute('/login')).toBe(true);
    expect(isPublicRoute('/auth/accept-invite')).toBe(true);
    expect(isPublicRoute('/robots.txt')).toBe(true);
    expect(isPublicRoute('/weekly')).toBe(false);
    expect(isPublicRoute('/login-evil')).toBe(false);
    expect(isPublicRoute('/api/admin/users/invite')).toBe(false);
  });

  it('marks API, auth, login and print routes as no-store', () => {
    expect(isNoStoreRoute('/api/deliverables/signed-urls')).toBe(true);
    expect(isNoStoreRoute('/auth/accept-invite')).toBe(true);
    expect(isNoStoreRoute('/login')).toBe(true);
    expect(isNoStoreRoute('/weekly/2026-W51/print')).toBe(true);
    expect(isNoStoreRoute('/weekly/2026-W51')).toBe(false);
  });
});
