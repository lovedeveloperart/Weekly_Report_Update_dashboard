// T-16, T-17 and RF-1..RF-5 against a production build and a FRESHLY SEEDED local stack:
//   npx supabase db reset && npm run bootstrap-admin && npm run build && npm run test:e2e
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Browser, type Page } from '@playwright/test';

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '')]),
);
if (!/127\.0\.0\.1|localhost/.test(env.NEXT_PUBLIC_SUPABASE_URL ?? '')) {
  throw new Error('E2E writes and publishes data: it only runs against a local Supabase stack');
}
const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? 'owner@example.local', password: process.env.E2E_ADMIN_PASSWORD ?? 'local-dev-owner-pass' };
const PASSWORD = 'e2e-only-passphrase-123';
const run = Date.now().toString(36);
const emails = { manager: `manager-${run}@example.local`, head: `head-${run}@example.local` };
const HEADLINE = 'สรุปความคืบหน้าประจำสัปดาห์สำหรับการทดสอบ';
const shots = process.env.E2E_SCREENSHOTS;

test.describe.configure({ mode: 'serial' });

async function signIn(browser: Browser, email: string, password: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await page.waitForURL(/\/weekly/);
  return page;
}

const snap = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

async function internalStrings() {
  const [tasks, notes] = await Promise.all([
    service.from('tasks').select('title').eq('visibility', 'team_internal'),
    service.from('snapshot_internal_notes').select('notes'),
  ]);
  const list = [...(tasks.data ?? []).map((t) => t.title), ...(notes.data ?? []).map((n) => n.notes)].filter(Boolean);
  expect(list.length).toBeGreaterThan(0);
  return list as string[];
}

test('T-16: robots and security headers', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  const headers = (await request.get('/login')).headers();
  expect(headers['x-robots-tag']).toContain('noindex');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['content-security-policy']).toContain("'nonce-");
});

test('T-17 / RF-1: no public sign-up; invite links survive prefetch and work once', async ({ browser, request }) => {
  const signup = await request.post(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/signup`, {
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
    data: { email: `intruder-${run}@example.local`, password: PASSWORD },
  });
  expect(signup.ok()).toBeFalsy();

  const admin = await signIn(browser, ADMIN.email, ADMIN.password);
  for (const [who, tier] of [['manager', 'manager'], ['head', 'head_of_procurement']] as const) {
    const res = await admin.request.post('/api/admin/users/invite', {
      data: { email: emails[who], full_name: `E2E ${who}`, role: 'viewer', viewer_tier: tier },
    });
    expect(res.status()).toBe(200);
    const { activationUrl } = await res.json();
    const link = new URL(activationUrl);
    const path = link.pathname + link.search;
    // Chat apps prefetch links: two GETs and a HEAD must not consume the token.
    await request.get(path);
    await request.get(path);
    await request.head(path);

    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(path);
    await page.getByRole('button', { name: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน' }).click();
    await page.locator('#new-password').fill(PASSWORD);
    await page.locator('#confirm-password').fill(PASSWORD);
    await page.getByRole('button', { name: 'บันทึกรหัสผ่านและเข้าใช้งาน' }).click();
    await page.waitForURL(/\/weekly/);
    await context.close();

    const replay = await browser.newPage();
    await replay.goto(path);
    await replay.getByRole('button', { name: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน' }).click();
    await expect(replay.getByText('ลิงก์นี้ใช้ไปแล้วหรือหมดอายุ')).toBeVisible();
    await replay.close();
  }
});

test('RF-3 / RF-4: draft, Meeting Mode privacy, publish, carry-over, immutable week', async ({ browser }) => {
  const page = await signIn(browser, ADMIN.email, ADMIN.password);
  const backlogBefore = (await service.from('tasks').select('id, carry_over_count').eq('status', 'backlog').order('id')).data;
  const activeBefore = (await service.from('tasks').select('id, carry_over_count').in('status', ['todo', 'in_progress', 'blocked']).order('id')).data!;

  await page.goto('/weekly');
  await snap(page, 'weekly-live');
  await page.getByRole('button', { name: 'เตรียมสรุปรอบสัปดาห์' }).click();
  await page.getByRole('button', { name: 'สร้าง Draft' }).click();
  await page.waitForURL(/\/weekly\/\d{4}-W\d{2}$/);
  const weekKey = page.url().split('/').pop()!;

  await page.getByRole('button', { name: 'แก้ Headline และโน้ต' }).click();
  await page.getByLabel(/Weekly Headline/).fill(HEADLINE);
  await page.getByLabel(/โน้ตภายในทีม/).fill('E2E_INTERNAL_NOTE');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByText(HEADLINE)).toBeVisible();

  const secrets = await internalStrings();
  await page.getByRole('button', { name: 'Preview Meeting Mode' }).click();
  await expect(page.getByText('Draft Preview · ซ่อน Internal แล้ว')).toBeVisible();
  const main = page.locator('main');
  for (const secret of secrets) await expect(main).not.toContainText(secret);
  await expect(main).not.toContainText('ระบุชื่อภายหลัง');
  await expect(page.getByRole('button', { name: /เผยแพร่|แก้ Headline|เตรียมสรุป/ })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toHaveCount(0);
  await snap(page, 'meeting-mode');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'เผยแพร่และปิดรอบสัปดาห์' }).click();
  await page.getByRole('button', { name: 'ยืนยันเผยแพร่' }).click();
  await expect(page.getByRole('button', { name: 'แก้ไขหมายเหตุหลังเผยแพร่' })).toBeVisible();

  const backlogAfter = (await service.from('tasks').select('id, carry_over_count').eq('status', 'backlog').order('id')).data;
  const activeAfter = (await service.from('tasks').select('id, carry_over_count').in('status', ['todo', 'in_progress', 'blocked']).order('id')).data!;
  expect(backlogAfter).toEqual(backlogBefore);
  expect(activeAfter.map((t) => t.carry_over_count)).toEqual(activeBefore.map((t) => t.carry_over_count + 1));

  await page.getByRole('button', { name: 'แก้ไขหมายเหตุหลังเผยแพร่' }).click();
  await page.getByLabel(/Weekly Headline/).fill(`${HEADLINE} (แก้ไข)`);
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByText(`${HEADLINE} (แก้ไข)`)).toBeVisible();
  const row = (await service.from('weekly_snapshots').select('status').eq('week_key', weekKey).single()).data;
  expect(row?.status).toBe('published');
  await page.context().close();
});

test('T-17: viewers land on the published week; Live never carries internal data', async ({ browser }) => {
  const secrets = await internalStrings();
  for (const [who, executive] of [['manager', false], ['head', true]] as const) {
    const page = await signIn(browser, emails[who], PASSWORD);
    await expect(page).toHaveURL(/\/weekly\/\d{4}-W\d{2}$/);
    await expect(page.getByText(`${HEADLINE} (แก้ไข)`)).toBeVisible();
    await expect(page.getByRole('button', { name: executive ? 'Executive View' : 'Operational View' })).toHaveAttribute('aria-pressed', 'true');
    const html = await (await page.goto('/weekly?mode=live'))!.text();
    for (const secret of secrets) expect(html).not.toContain(secret);
    await expect(page.getByRole('button', { name: 'เตรียมสรุปรอบสัปดาห์' })).toHaveCount(0);
    await page.goto('/weekly/1999-W01');
    await expect(page).toHaveURL(/\/weekly(\/\d{4}-W\d{2})?$/);
    await page.goto('/settings');
    await expect(page).not.toHaveURL(/\/settings/);
    await page.context().close();
  }
});

test('RF-4 / RF-2: print brief is uncached, masked, non-financial', async ({ browser }) => {
  const page = await signIn(browser, ADMIN.email, ADMIN.password);
  const secrets = await internalStrings();
  const week = (await service.from('weekly_snapshots').select('week_key').order('week_key', { ascending: false }).limit(1).single()).data!.week_key;
  const res = (await page.goto(`/weekly/${week}/print?view=operational&maskAliases=true`))!;
  expect(res.headers()['cache-control']).toContain('no-store');
  const html = await res.text();
  expect(html).not.toContain('ระบุชื่อภายหลัง');
  for (const secret of [...secrets, 'E2E_INTERNAL_NOTE']) expect(html).not.toContain(secret);
  await expect(page.locator('.print-brief-root')).not.toContainText(/฿|บาท|Amount|Rebate %/);
  await expect(page.getByText('DIST-01')).toBeVisible();
  await snap(page, 'print-brief');
  if (shots) await page.pdf({ path: `${shots}/print-brief.pdf`, preferCSSPageSize: true, printBackground: true });
  await page.context().close();
});

test('RF-5: a redacted screenshot uploads and loads through a signed URL', async ({ browser }) => {
  const page = await signIn(browser, ADMIN.email, ADMIN.password);
  await page.goto('/deliverables');
  await page.getByRole('button', { name: 'อัปโหลดภาพชิ้นงาน' }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 400;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 640, 400);
    g.fillStyle = '#171717';
    g.font = '32px sans-serif';
    g.fillText('E2E sample screenshot', 40, 80);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.locator('input[type=file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const box = (await page.getByLabel('พื้นที่เซ็นเซอร์ภาพ ลากเมาส์เพื่อวาดกรอบ').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 80);
  await page.mouse.up();
  const title = `E2E shot ${run}`;
  await page.getByLabel(/ชื่อชิ้นงาน/).fill(title);
  await page.getByRole('button', { name: /บันทึก|อัปโหลด/ }).last().click();
  const image = page.getByRole('img', { name: title });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  expect(await image.getAttribute('src')).toContain('/object/sign/deliverables/');
  await snap(page, 'deliverables');
  for (const [path, name] of [['/workstreams/partnership-dashboard', 'workstream'], ['/settings', 'settings']]) {
    await page.goto(path);
    await snap(page, name);
  }
  await page.context().close();
});

test('a modal opened inside an animated tab panel covers the whole viewport', async ({ browser }) => {
  const page = await signIn(browser, ADMIN.email, ADMIN.password);
  await page.goto('/workstreams/partnership-dashboard');
  await page.getByRole('button', { name: 'อัปโหลดภาพชิ้นงาน' }).click();
  // A transform left on an ancestor would make `position: fixed` relative to that ancestor.
  await expect.poll(() => page.locator('[data-modal]').boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize()! });
  await page.context().close();
});

/** RFC 6238 code (SHA-1, 30 s, 6 digits) from a base32 secret. */
function totp(secret: string): string {
  const bits = [...secret.replace(/=+$/, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('2FA: a password alone reaches no data once TOTP is verified', async ({ browser }) => {
  const email = `mfa-${run}@example.local`;
  const created = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  expect(created.error).toBeNull();
  const profile = await service.from('profiles').upsert({ id: created.data.user!.id, email, full_name: 'E2E MFA', role: 'editor', is_active: true });
  expect(profile.error).toBeNull();

  const client = () => createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const enrolled = client();
  expect((await enrolled.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull();
  const factor = await enrolled.auth.mfa.enroll({ factorType: 'totp' });
  expect(factor.error).toBeNull();
  const secret = factor.data!.totp.secret;
  expect((await enrolled.auth.mfa.challengeAndVerify({ factorId: factor.data!.id, code: totp(secret) })).error).toBeNull();
  expect((await enrolled.from('workstreams').select('id')).data!.length).toBeGreaterThan(0);

  // Same password, no code: talk to the API directly, bypassing the web app.
  const thief = client();
  expect((await thief.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull();
  for (const table of ['workstreams', 'tasks', 'profiles', 'cycle_entities', 'weekly_snapshots'] as const) {
    expect((await thief.from(table).select('id')).data, table).toEqual([]);
  }
  expect((await thief.rpc('get_team_roster')).data).toEqual([]);
  expect((await thief.rpc('prepare_weekly_draft', {})).error?.code).toBe('42501');
  expect((await thief.auth.updateUser({ password: 'taken-over-passphrase-456' })).error).not.toBeNull();
  expect((await thief.auth.mfa.unenroll({ factorId: factor.data!.id })).error).not.toBeNull();
  // Nor may they register their own authenticator and climb to aal2 with it.
  const rogue = await thief.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'rogue' });
  expect(rogue.error).not.toBeNull();

  // The real owner still gets in through the web app with the code.
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await page.locator('#totp').fill(totp(secret));
  await page.getByRole('button', { name: 'ยืนยันรหัส 6 หลัก' }).click();
  await page.waitForURL(/\/weekly/);
  await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toContainText('Procurement Dashboard');
  await context.close();
});

test('password: a change needs the current one, a reset link does not', async ({ browser }) => {
  const email = `pw-${run}@example.local`;
  const created = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  const id = created.data.user!.id;
  expect((await service.from('profiles').upsert({ id, email, full_name: 'E2E Password', role: 'editor', is_active: true })).error).toBeNull();

  // Enforced by the auth server, not just by the form.
  const api = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  await api.auth.signInWithPassword({ email, password: PASSWORD });
  expect((await api.auth.updateUser({ password: 'hijacked-passphrase-456' })).error).not.toBeNull();

  const next = 'changed-passphrase-456';
  const page = await signIn(browser, email, PASSWORD);
  await page.goto('/account');
  await page.getByLabel('รหัสผ่านปัจจุบัน').fill('not-the-password');
  await page.getByLabel(/รหัสผ่านใหม่/).fill(next);
  await page.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click();
  await expect(page.getByText('รหัสผ่านปัจจุบันไม่ถูกต้อง')).toBeVisible();
  await page.getByLabel('รหัสผ่านปัจจุบัน').fill(PASSWORD);
  await page.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click();
  await expect(page.getByText('เปลี่ยนรหัสผ่านแล้ว')).toBeVisible();
  await page.context().close();
  await (await signIn(browser, email, next)).context().close();

  // Someone who forgot the password has no current one to give.
  const admin = await signIn(browser, ADMIN.email, ADMIN.password);
  const res = await admin.request.post(`/api/admin/users/${id}/reset-link`);
  expect(res.status()).toBe(200);
  const link = new URL((await res.json()).activationUrl);
  await admin.context().close();
  const reset = await (await browser.newContext()).newPage();
  await reset.goto(link.pathname + link.search);
  await reset.getByRole('button', { name: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน' }).click();
  await reset.locator('#new-password').fill('reset-passphrase-789');
  await reset.locator('#confirm-password').fill('reset-passphrase-789');
  await reset.getByRole('button', { name: 'บันทึกรหัสผ่านและเข้าใช้งาน' }).click();
  await reset.waitForURL(/\/weekly/);
  await reset.context().close();
});
