import { readFileSync } from 'node:fs';
import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

export const E2E_ADMIN = { email: 'owner@cadence.local', password: 'local-dev-password-1' };

/** Values from .env.local (local stack only). The service key is used for assertions, never by the app UI. */
export const env: Record<string, string> = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);

/** Strings that exist only in team_internal seed rows / internal notes. */
export const INTERNAL_MARKERS = ['เตรียมสรุปประเด็นก่อนนัดทบทวนกับ Manager', 'รีแฟกเตอร์ SQL View', 'หมายเหตุภายในตัวอย่าง'];
export const leaks = (html: string) => INTERNAL_MARKERS.filter((m) => html.includes(m));

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { waitUntil: 'commit' });
}

export async function adminPage(browser: Browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  return page;
}

/** Service-role REST read for assertions (bypasses RLS on purpose). */
export async function serviceSelect<T = Record<string, unknown>>(request: APIRequestContext, path: string): Promise<T[]> {
  const res = await request.get(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as T[];
}

export async function servicePatch(request: APIRequestContext, path: string, body: unknown) {
  const res = await request.patch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
    data: body,
  });
  expect(res.ok()).toBeTruthy();
}

/** Admin invite through the real API, then human activation through the anti-prefetch page. */
export async function inviteAndActivate(admin: Page, browser: Browser, user: { email: string; full_name: string; role: string; viewer_tier: string | null; password: string }) {
  const res = await admin.request.post('/api/admin/users/invite', { data: { email: user.email, full_name: user.full_name, role: user.role, viewer_tier: user.viewer_tier } });
  expect(res.status()).toBe(201);
  const { activationUrl } = (await res.json()) as { activationUrl: string };
  const path = new URL(activationUrl).pathname + new URL(activationUrl).search;
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(path);
  await page.getByRole('button', { name: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน' }).click();
  await page.getByLabel('รหัสผ่านใหม่').fill(user.password);
  await page.getByLabel('ยืนยันรหัสผ่าน').fill(user.password);
  await page.getByRole('button', { name: 'ตั้งรหัสผ่าน' }).click();
  await page.waitForURL('**/weekly**');
  return { page, activationPath: path };
}

export const headline = (page: Page) => page.locator('p.eyebrow-en', { hasText: 'Weekly headline' });
