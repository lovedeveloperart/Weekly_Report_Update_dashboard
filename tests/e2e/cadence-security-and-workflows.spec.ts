/**
 * Full-stack verification (plan Task 16): T-01/T-10 (API lockout), T-16, T-17 + RF-1..RF-5.
 * Runs serially against `npm run build && npm start` and the local Supabase stack (reset in globalSetup).
 */
import { test, expect, type Page } from '@playwright/test';
import { env, inviteAndActivate, leaks, login, adminPage, serviceSelect, servicePatch } from './helpers';

test.describe.configure({ mode: 'serial' });

const MANAGER = { email: 'manager@cadence.local', full_name: 'Manager', role: 'viewer', viewer_tier: 'manager', password: 'manager-password-12' };
const HEAD = { email: 'head@cadence.local', full_name: 'Head of Procurement', role: 'viewer', viewer_tier: 'head_of_procurement', password: 'head-password-1234' };
const REAL_NAME = 'บริษัท ชื่อจริงทดสอบ จำกัด';

test('T-16: robots.txt and hardened headers', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /');
  const login = await request.get('/login');
  const h = login.headers();
  expect(h['x-robots-tag']).toBe('noindex, nofollow, noarchive, nosnippet');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['cache-control']).toBe('private, no-store');
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  const weekly = await request.get('/weekly', { maxRedirects: 0 });
  expect(weekly.status()).toBe(307);
  expect(weekly.headers()['location']).toContain('/login');
});

test('T-01 / T-10: anonymous API access is locked out', async ({ request }) => {
  const anon = { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}` };
  for (const table of ['tasks', 'profiles', 'weekly_snapshots', 'snapshot_internal_notes', 'cycle_entities']) {
    const r = await request.get(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${table}?select=*`, { headers: anon });
    expect(r.ok() ? await r.json() : []).toEqual([]);
  }
  const rpc = await request.post(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/live_weekly_preview`, { headers: anon, data: {} });
  expect(rpc.status()).toBeGreaterThanOrEqual(400);
  const signed = await request.post('/api/deliverables/signed-urls', { data: { source: 'deliverable', id: '00000000-0000-0000-0000-000000000000', paths: [] } });
  expect(signed.status()).toBe(401);
  expect(signed.headers()['cache-control']).toBe('private, no-store');
});

test('T-17 / RF-1: sign-up disabled; invite links survive prefetch, activate once, never replay', async ({ browser, request }) => {
  const signup = await request.post(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/signup`, {
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
    data: { email: 'stranger@example.com', password: 'stranger-password-1' },
  });
  expect(signup.status()).toBe(422);

  const admin = await adminPage(browser);
  const res = await admin.request.post('/api/admin/users/invite', { data: { ...MANAGER, password: undefined } });
  expect(res.status()).toBe(201);
  const { activationUrl } = (await res.json()) as { activationUrl: string };
  const path = new URL(activationUrl).pathname + new URL(activationUrl).search;
  // Teams / LINE previewers and Safe Links fetch the URL before the human does.
  for (const method of ['get', 'get', 'head'] as const) expect((await request[method](path)).status()).toBe(200);

  const ctx = await browser.newContext();
  const human = await ctx.newPage();
  await human.goto(path);
  await human.getByRole('button', { name: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน' }).click();
  await expect(human).toHaveURL(/\/auth\/accept-invite$/);
  await human.getByLabel('รหัสผ่านใหม่').fill('short');
  await human.getByLabel('ยืนยันรหัสผ่าน').fill('short');
  await human.getByRole('button', { name: 'ตั้งรหัสผ่าน' }).click();
  await expect(human.getByText('รหัสผ่านต้องมีอย่างน้อย 12 ตัวอักษร')).toBeVisible();
  await human.getByLabel('รหัสผ่านใหม่').fill(MANAGER.password);
  await human.getByLabel('ยืนยันรหัสผ่าน').fill(MANAGER.password);
  await human.getByRole('button', { name: 'ตั้งรหัสผ่าน' }).click();
  await human.waitForURL('**/weekly**');

  const replay = await (await browser.newContext()).newPage();
  await replay.goto(path);
  await replay.getByRole('button', { name: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน' }).click();
  await expect(replay.getByText(/ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว/)).toBeVisible();
});

test('T-17 (Viewer Option A): viewers land on the latest published week with their default view; Live is leadership-only', async ({ browser }) => {
  const admin = await adminPage(browser);
  const { page: head } = await inviteAndActivate(admin, browser, HEAD);
  await expect(head.getByText(/กำลังดูสรุปรอบล่าสุด \(\d{4}-W\d{2}\)/)).toBeVisible();
  await expect(head.getByRole('radio', { name: 'Executive View' })).toHaveAttribute('aria-checked', 'true');
  expect(leaks(await head.content())).toEqual([]);

  const manager = await (await browser.newContext()).newPage();
  await login(manager, MANAGER.email, MANAGER.password);
  await manager.goto('/weekly');
  await expect(manager.getByRole('radio', { name: 'Operational View' })).toHaveAttribute('aria-checked', 'true');
  await manager.getByRole('link', { name: /ดูความคืบหน้าสดสัปดาห์นี้/ }).click();
  await expect(manager.getByText(/กำลังดูข้อมูลสดสัปดาห์/)).toBeVisible();
  expect(leaks(await manager.content())).toEqual([]);
  // Admin-only surfaces stay closed to viewers.
  expect((await manager.request.post('/api/admin/users/invite', { data: { email: 'x@x.local', full_name: 'X', role: 'editor' } })).status()).toBe(403);
  await manager.goto('/settings');
  await expect(manager).toHaveURL(/\/weekly/);
});

async function draftPage(admin: Page) {
  await admin.goto('/weekly');
  await admin.getByRole('button', { name: 'เตรียมสรุปรอบสัปดาห์' }).click();
  await admin.locator('input[name=draft-week]').first().check();
  await admin.getByRole('button', { name: 'เตรียม Draft' }).click();
  await admin.waitForURL(/\/weekly\/\d{4}-W\d{2}$/);
  await expect(admin.getByText(/Draft ·/).first()).toBeVisible();
  return new URL(admin.url()).pathname.split('/').pop()!;
}

test('RF-3 / RF-4: draft in Meeting Mode is veiled; publish carries over committed work only; published notes stay editable', async ({ browser, request }) => {
  const [entity] = await serviceSelect<{ id: string }>(request, 'cycle_entities?select=id&alias_code=eq.DIST-03&limit=1');
  await servicePatch(request, `cycle_entities?id=eq.${entity.id}`, { display_name: REAL_NAME });
  const before = await serviceSelect<{ id: string; status: string; carry_over_count: number }>(request, 'tasks?select=id,status,carry_over_count');

  const admin = await adminPage(browser);
  admin.on('dialog', (d) => d.accept());
  const weekKey = await draftPage(admin);

  // Viewer asking for the draft URL learns nothing.
  const viewer = await (await browser.newContext()).newPage();
  await login(viewer, HEAD.email, HEAD.password);
  await viewer.goto(`/weekly/${weekKey}`);
  await expect(viewer).toHaveURL(/\/weekly$/);

  // Meeting Mode on the draft: no internal data in DOM or RSC payload, no real names, no edit controls.
  const reload = admin.waitForEvent('framenavigated');
  await admin.getByRole('button', { name: 'Preview Meeting Mode' }).click();
  await reload;
  await expect(admin.getByText(/Draft Preview · ซ่อน Internal แล้ว/)).toBeVisible();
  // Internal data is an access boundary: absent from the whole HTML, RSC payload included.
  const html = await admin.content();
  expect(leaks(html)).toEqual([]);
  // The alias mask is a screen-share aid (every signed-in role may see real names, and A unmasks
  // instantly), so real names must be absent from what is rendered: DOM text and title tooltips.
  const rendered = await admin.evaluate(() => {
    const c = document.body.cloneNode(true) as HTMLElement;
    c.querySelectorAll('script').forEach((s) => s.remove());
    return c.outerHTML;
  });
  expect(rendered).not.toContain(REAL_NAME);
  await expect(admin.getByRole('button', { name: /เผยแพร่|แก้ไขหมายเหตุ|เตรียมสรุป|Headline \// })).toHaveCount(0);
  await expect(admin.getByRole('navigation', { name: 'เมนูหลัก' })).toHaveCount(0);
  await admin.keyboard.press('Escape');
  await expect(admin.getByRole('navigation', { name: 'เมนูหลัก' })).toBeVisible();

  // Publish requires a headline.
  await admin.getByRole('button', { name: 'เผยแพร่และปิดรอบสัปดาห์' }).click();
  await admin.getByLabel('Weekly Headline').fill('E2E: Procurement คืบหน้าตามแผน Partnership เร่งเคลียร์ Mismatch');
  await admin.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(admin.getByRole('dialog')).toHaveCount(0);
  await admin.getByRole('button', { name: 'เผยแพร่และปิดรอบสัปดาห์' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'เผยแพร่และปิดรอบสัปดาห์' }).click();
  await expect(admin.getByText(/เผยแพร่เมื่อ/)).toBeVisible();

  const after = await serviceSelect<{ id: string; status: string; carry_over_count: number; last_carried_week_key: string | null; workstream_id: string }>(
    request,
    'tasks?select=id,status,carry_over_count,last_carried_week_key,workstream_id',
  );
  const ws = await serviceSelect<{ id: string; status: string }>(request, 'workstreams?select=id,status');
  const wsStatus = Object.fromEntries(ws.map((w) => [w.id, w.status]));
  for (const t of after) {
    const prev = before.find((b) => b.id === t.id)!;
    const carries = ['todo', 'in_progress', 'blocked'].includes(t.status) && wsStatus[t.workstream_id] !== 'archived';
    expect.soft(t.carry_over_count, `${t.id} (${t.status})`).toBe(prev.carry_over_count + (carries ? 1 : 0));
    if (carries) expect.soft(t.last_carried_week_key).toBe(weekKey);
  }

  // Editorial amendment keeps the snapshot published.
  await admin.getByRole('button', { name: 'แก้ไขหมายเหตุหลังเผยแพร่' }).click();
  await admin.getByLabel('Weekly Headline').fill('E2E: แก้ไขหัวข้อหลังเผยแพร่แล้ว');
  await admin.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(admin.getByText('E2E: แก้ไขหัวข้อหลังเผยแพร่แล้ว')).toBeVisible();
  await expect
    .poll(async () => (await serviceSelect<{ status: string; headline: string }>(request, `weekly_snapshots?select=status,headline&week_key=eq.${weekKey}`))[0])
    .toEqual({ status: 'published', headline: 'E2E: แก้ไขหัวข้อหลังเผยแพร่แล้ว' });

  // Viewer now lands on the new week.
  await viewer.goto('/weekly');
  await expect(viewer.getByText(new RegExp(`กำลังดูสรุปรอบล่าสุด \\(${weekKey}\\)`))).toBeVisible();
});

test('RF-4 / RF-2: print brief is no-store, masks names, never carries internal data or money', async ({ browser }) => {
  const admin = await adminPage(browser);
  for (const week of ['live', null]) {
    const path = week ?? (await admin.goto('/weekly').then(() => admin.locator('nav[aria-label="เลือกสัปดาห์"] a[href^="/weekly/2"]').last().getAttribute('href')));
    const url = week ? '/weekly/live/print?view=operational&maskAliases=true' : `${path}/print?view=operational&maskAliases=true`;
    const res = await admin.goto(url);
    expect(res!.headers()['cache-control']).toBe('private, no-store');
    const html = await admin.content();
    expect(html).not.toContain(REAL_NAME);
    expect(leaks(html)).toEqual([]);
    expect(await admin.locator('.print-brief-root').innerText()).not.toMatch(/฿|บาท|Amount|Rebate %/i);
    await expect(admin.getByText('DIST-03').first()).toBeVisible();
    const pdf = await admin.pdf({ preferCSSPageSize: true, printBackground: true });
    expect(pdf.byteLength).toBeGreaterThan(10_000);
  }
  await admin.goto('/weekly/live/print?view=operational&maskAliases=false');
  expect(await admin.content()).toContain(REAL_NAME);
});

test('RF-5: redacted upload lands in the private bucket and an expired signed URL refreshes once', async ({ browser, request }) => {
  const title = `E2E redacted shot ${Date.now()}`;
  const admin = await adminPage(browser);
  await admin.goto('/deliverables');
  await admin.getByRole('button', { name: /อัปโหลด \/ วางภาพ/ }).click();
  await admin.locator('input[type=file]').setInputFiles('tests/e2e/fixtures-sample.png');
  const canvas = admin.getByLabel('พื้นที่ลากกรอบเบลอ');
  const box = (await canvas.boundingBox())!;
  const s = box.width / 2400;
  await admin.mouse.move(box.x + 200 * s, box.y + 200 * s);
  await admin.mouse.down();
  await admin.mouse.move(box.x + 1100 * s, box.y + 600 * s, { steps: 6 });
  await admin.mouse.up();
  await admin.getByLabel('ชื่อชิ้นงาน (Title)').fill(title);
  await admin.getByRole('button', { name: 'บันทึกภาพที่เซ็นเซอร์แล้ว' }).click();
  await expect(admin.getByRole('dialog')).toHaveCount(0, { timeout: 20_000 });

  const [row] = await serviceSelect<{ id: string; image_path: string }>(request, `deliverables?select=id,image_path&title=eq.${encodeURIComponent(title)}`);
  expect(row.image_path).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/);
  const stored = await request.get(`${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/deliverables/${row.image_path}`, {
    headers: { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
  });
  expect(stored.headers()['content-type']).toBe('image/webp');
  // The bucket is private: no public URL works.
  expect((await request.get(`${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/deliverables/${row.image_path}`)).ok()).toBe(false);

  // Expire the first signed URL: the image must ask the server once for a fresh one.
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, 'owner@cadence.local', 'local-dev-password-1');
  let failed = false;
  await page.route('**/storage/v1/object/sign/**', (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({ status: 403, body: 'expired' });
    }
    return route.continue();
  });
  const refresh = page.waitForRequest('**/api/deliverables/signed-urls');
  await page.goto('/deliverables');
  await refresh;
  const shot = page.locator(`main img[alt="${title}"]`);
  await expect.poll(() => shot.evaluate((i: HTMLImageElement) => (i.complete ? i.naturalWidth : 0)), { timeout: 15_000 }).toBeGreaterThan(0);
  expect(failed).toBe(true);
});
