import { describe, it, expect } from 'vitest';
import robots from '@/app/robots';
import { buildSecurityHeaders, isPublicRoute } from '@/lib/security/headers';

describe('Security Headers, Robots & Public Route Allowlist (T-16)', () => {
  it('disallows all crawlers in robots.txt', () => {
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('builds strict production CSP and hardened headers with nonce', () => {
    const h = buildSecurityHeaders({ nonce: 'abc123', supabaseHost: 'projref.supabase.co', isDev: false, noStore: true });
    expect(h['X-Robots-Tag']).toBe('noindex, nofollow, noarchive, nosnippet');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Cache-Control']).toBe('private, no-store');
    expect(h['Content-Security-Policy']).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(h['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(h['Content-Security-Policy']).toContain("img-src 'self' blob: data: https://projref.supabase.co");
    expect(h['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(h['Content-Security-Policy']).toContain('upgrade-insecure-requests');
  });

  it('allows a plain-http local Supabase origin without upgrading it to https', () => {
    const csp = buildSecurityHeaders({ nonce: 'n', supabaseHost: 'http://127.0.0.1:54321', isDev: false })['Content-Security-Policy'];
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('permits only /login, /auth/accept-invite, and /robots.txt without auth', () => {
    expect(isPublicRoute('/login')).toBe(true);
    expect(isPublicRoute('/auth/accept-invite')).toBe(true);
    expect(isPublicRoute('/robots.txt')).toBe(true);
    expect(isPublicRoute('/weekly')).toBe(false);
    expect(isPublicRoute('/api/admin/users/invite')).toBe(false);
    expect(isPublicRoute('/login-anything')).toBe(false);
  });
});
