# Cadence — Deployment & Operations Runbook

คู่มือติดตั้งและดูแลระบบ Cadence สำหรับ Owner (Admin)

- **ต้นทุน:** $0/เดือน
- **บัญชีคลาวด์:** 2 บัญชีเท่านั้น คือ **Vercel Hobby** และ **Supabase Free**
- **ไม่ใช้:** SMTP, Magic Link และ Email OTP

---

## 1. สิ่งที่ต้องมี (Prerequisites)

| สิ่งที่ต้องมี | ใช้ทำอะไร |
|---|---|
| GitHub account | เก็บโค้ด และให้ Vercel deploy ให้อัตโนมัติ |
| Supabase account (Free) | Postgres, Auth, Private Storage |
| Vercel account (Hobby) | Host เว็บ Next.js |
| Node.js 22 LTS | รันคำสั่ง `npm` และ Supabase CLI |
| Docker Desktop | ใช้เฉพาะตอนรัน Supabase ในเครื่อง (local dev และ SQL tests) |

> **Windows + OneDrive:** เก็บโค้ดไว้นอก OneDrive เสมอ เช่น `D:\dev\cadence`
>
> ห้ามรัน `npm install` หรือ `next build` ในโฟลเดอร์ที่ OneDrive sync อยู่ เพราะ OneDrive จะล็อกไฟล์ใน `node_modules/` และ `.next/` ทำให้เกิด error `EBUSY` / `EPERM`
>
> ไฟล์ `.env.local` ต้องอยู่ในเครื่องเท่านั้น ห้ามเก็บไว้ใน OneDrive และห้าม commit

---

## 2. รันในเครื่อง (Local development)

```bash
git clone https://github.com/lovedeveloperart/Weekly_Report_Update_dashboard.git D:\dev\cadence
```

```bash
cd D:\dev\cadence
```

```bash
npm ci
```

เปิด Docker Desktop ก่อน แล้วรัน:

```bash
npx supabase start
```

คำสั่งนี้จะสร้าง Postgres พร้อมรัน migrations ทั้งหมด และ `supabase/seed.sql`

เสร็จแล้วรันคำสั่งนี้เพื่อดู URL และ keys:

```bash
npx supabase status
```

คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ค่าจาก `supabase status`:

- `NEXT_PUBLIC_SUPABASE_URL` = `API_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `ANON_KEY` (ใช้ `PUBLISHABLE_KEY` แทนได้)
- `SUPABASE_SERVICE_ROLE_KEY` = `SERVICE_ROLE_KEY` (ใช้ `SECRET_KEY` แทนได้) **ห้ามใส่ prefix `NEXT_PUBLIC_`**
- `NEXT_PUBLIC_APP_URL` = `http://localhost:3000`

สร้าง Admin คนแรกในเครื่อง (ใช้รหัสผ่านอย่างน้อย 12 ตัวอักษร):

```bash
BOOTSTRAP_ADMIN_EMAIL=owner@cadence.local BOOTSTRAP_ADMIN_PASSWORD='change-me-12chars' BOOTSTRAP_ADMIN_NAME='Project Owner' npx tsx --env-file=.env.local scripts/bootstrap-admin.ts
```

บน Windows PowerShell ให้ตั้งตัวแปรก่อน แล้วค่อยรัน script:

```bash
$env:BOOTSTRAP_ADMIN_EMAIL='owner@cadence.local'; $env:BOOTSTRAP_ADMIN_PASSWORD='change-me-12chars'; npx tsx --env-file=.env.local scripts/bootstrap-admin.ts
```

เปิดเว็บที่ http://localhost:3000:

```bash
npm run dev
```

### ตรวจคุณภาพก่อน push

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npx supabase test db
```

`npx supabase test db` คือชุด pgTAP สำหรับ RLS, triggers, RPCs และ Storage

---

## 3. ตั้งค่า Supabase (Production)

1. **สร้าง Project:** ไปที่ supabase.com → New project แนะนำ Region `Southeast Asia (Singapore)` ตั้งรหัสผ่าน database ให้แข็งแรง แล้วเก็บไว้ใน password manager
2. **ตั้งค่า Auth ตาม Option A (Authentication → Sign In / Providers → Email):**

   | Setting | ค่าที่ต้องตั้ง |
   |---|---|
   | Enable Email provider | **ON** |
   | Allow new users to sign up | **OFF** (invite-only) |
   | Confirm email | **ON** |
   | Minimum password length | **12** |
   | Custom SMTP | **ไม่ตั้งค่า** |
   | Magic Link / Email OTP | ไม่มีปุ่มในแอป (ไม่ใช้) |

3. **เปิด MFA (Authentication → Multi-Factor):** TOTP = **Enabled**
4. **ตั้ง URL (Authentication → URL Configuration):** Site URL = URL ของ Vercel เช่น `https://cadence-xxxx.vercel.app`
5. **Link และ push migrations จากเครื่อง:**

   ```bash
   npx supabase login
   ```

   ```bash
   npx supabase link --project-ref <PROJECT_REF>
   ```

   ```bash
   npx supabase db push
   ```

   คำสั่งนี้สร้าง 15 ตาราง, RLS, RPCs และ bucket `deliverables` (private, 5 MB, WebP/PNG เท่านั้น)

6. **สร้าง Admin คนแรก:** ทำก่อนรัน seed เพราะ seed จะใช้ Admin คนนี้เป็น owner ของงานทั้งหมด
   - สร้างไฟล์ `.env.production.local` ในเครื่อง ใส่ URL และ service role key ของ project จริง (ห้าม commit)
   - รันคำสั่งนี้:

     ```bash
     BOOTSTRAP_ADMIN_EMAIL=<อีเมลจริง> BOOTSTRAP_ADMIN_PASSWORD='<รหัส >= 12 ตัว>' BOOTSTRAP_ADMIN_NAME='<ชื่อ>' npx tsx --env-file=.env.production.local scripts/bootstrap-admin.ts
     ```

7. **ใส่ข้อมูลเริ่มต้น:** เปิด Supabase Dashboard → SQL Editor แล้ววางเนื้อหาไฟล์ `supabase/seed.sql` แล้วกด Run
   - seed รันซ้ำได้ ไม่สร้างข้อมูลซ้ำ
   - ไม่มีชื่อคู่ค้าจริง และไม่มีตัวเลขเงิน

---

## 4. Deploy บน Vercel

1. Vercel → Add New → Project → Import repository จาก GitHub (Framework preset: Next.js)
2. ตั้ง Environment Variables ทั้งใน Production และ Preview:

   | Name | Value | หมายเหตุ |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` | |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key | เปิดเผยได้ เพราะ RLS คุมสิทธิ์อยู่ |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key | **Server only ห้ามใส่ `NEXT_PUBLIC_`** |
   | `NEXT_PUBLIC_APP_URL` | `https://cadence-xxxx.vercel.app` | ใช้สร้างลิงก์ invite และ reset |

3. กด Deploy แล้วตรวจ 4 ข้อนี้:
   - เปิด `/robots.txt` ต้องเห็น `Disallow: /`
   - ดู Response headers ใน DevTools ต้องมี `X-Robots-Tag: noindex`, `X-Frame-Options: DENY` และ `Content-Security-Policy`
   - เปิด `/weekly` โดยยังไม่ login ต้องถูกส่งไป `/login`
   - Login ด้วยบัญชี Admin ได้
4. แนะนำให้เปิด 2FA ของ Admin ทันที ที่หน้า `/account` → เปิดใช้งาน 2FA

---

## 5. เชิญทีมงาน (Option A: ไม่ส่งอีเมล)

1. Admin ไปที่ `/settings` → เชิญสมาชิกใหม่ แล้วกรอกอีเมล, ชื่อ และบทบาท
   - Viewer ต้องเลือกระดับ: Manager หรือ Head of Procurement
   - Head of Procurement จะเริ่มต้นที่ Executive View
2. กด **สร้างลิงก์เชิญสมาชิกใหม่** แล้ว **คัดลอกลิงก์เชิญชวน** ส่งทาง Microsoft Teams หรือ LINE
   - ลิงก์ใช้ได้ครั้งเดียว และจะไม่แสดงซ้ำหลังปิดหน้าต่าง
3. ลิงก์ปลอดภัยจากตัวพรีวิวลิงก์: เปิดลิงก์แล้วจะเห็นแค่ปุ่ม **ยืนยันการเข้าร่วมและตั้งรหัสผ่าน** token จะถูกใช้เมื่อคนกดปุ่มเท่านั้น ดังนั้น Teams, LINE หรือ Microsoft Defender Safe Links ที่เปิดลิงก์ล่วงหน้าจะไม่ทำให้ลิงก์ใช้ไม่ได้
4. **ลืมรหัสผ่าน:** ไปที่ `/settings` → แถวของสมาชิกคนนั้น → **สร้างลิงก์รีเซ็ตรหัสผ่าน** แล้วส่งให้แบบเดียวกัน
5. **ปิดการใช้งาน:** เอาเครื่องหมายออกจากช่อง "ใช้งานอยู่" มีผลทันที
   - RLS จะตัดสิทธิ์เข้าถึงข้อมูล
   - บัญชีถูก ban และ refresh token ใช้ไม่ได้
   - ระบบไม่อนุญาตให้ปิดหรือลด role ของ Admin คนสุดท้าย

---

## 6. รอบการทำงานประจำสัปดาห์

1. ระหว่างสัปดาห์: อัปเดต task, issue, routine และ cycle matrix ตามปกติ อัปโหลดภาพที่ `/deliverables` (กด Ctrl+V จาก Snipping Tool แล้วเบลอข้อมูลก่อนอัปโหลด)
2. ก่อนประชุม: ไปที่ `/weekly` → **เตรียมสรุปรอบสัปดาห์** → เขียน Weekly Headline, เลือกภาพแนะนำ และเขียนโน้ตภายในทีม
3. ระหว่างประชุม: เปิด **Meeting Mode** ระบบจะซ่อนข้อมูลภายในทีมและปุ่มแก้ไขทั้งหมด รวมถึงตอนเปิด Draft
4. หลังประชุม: กด **เผยแพร่และปิดรอบสัปดาห์** ระบบจะบันทึกถาวร และนับงานค้าง +1 สัปดาห์ให้อัตโนมัติ
5. **ส่งออก PDF:** ใช้ `/weekly/<week>/print` แล้วกด Save as PDF ของ browser (A4 แนวนอน)

---

## 7. Supabase หยุดชั่วคราวเพราะไม่มีการใช้งาน 7 วัน (Free tier)

Supabase Free จะหยุด project อัตโนมัติเมื่อไม่มีการใช้งานติดต่อกัน 7 วัน ซึ่งมักเกิดช่วงหยุดยาว เช่น สงกรานต์และปีใหม่

- **อาการ:** หน้าเว็บแสดงข้อความ "ฐานข้อมูลอยู่ระหว่างพักการใช้งานชั่วคราว" แทน error
- **วิธีแก้ (ประมาณ 1 นาที):**
  1. Login supabase.com → เลือก project
  2. กด **Resume project** หรือ **Restore project**
  3. รอให้สถานะเป็น Healthy แล้ว refresh หน้าเว็บ ข้อมูลไม่หาย
- **ป้องกัน:** ช่วงหยุดยาว ให้ใครสักคนเปิดเว็บ 1 ครั้งระหว่างวันหยุด

---

## 8. สำรองข้อมูล (Backup)

- ไปที่ `/settings` → **Export Workspace JSON** จะได้ข้อมูลทั้ง 15 ตารางเป็น JSON (ไม่รวมไฟล์ภาพ)
- แนะนำทำทุกเดือน และเก็บไว้ในพื้นที่ของบริษัท
- Supabase Free ไม่มี point-in-time recovery ไฟล์ JSON นี้จึงเป็นสำเนาสำรองหลัก

---

## 9. กรณีฉุกเฉิน: อัปโหลดภาพที่ยังไม่ได้เบลอ (Emergency Unredacted Purge)

1. Admin เปิด `/deliverables` → เลือกชิ้นงาน → **ลบ**
   - Admin ลบได้แม้ชิ้นงานจะถูกบันทึกในสรุปที่เผยแพร่แล้ว
   - Editor ลบได้เฉพาะชิ้นงานที่ยังไม่ถูกบันทึกในสรุป
2. เมื่อลบแล้ว signed URL เดิมจะใช้ไม่ได้ทันที ส่วนสรุปย้อนหลังจะแสดง "ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว"
3. อัปโหลดภาพที่เบลอถูกต้องใหม่อีกครั้ง

---

## 10. แก้ปัญหาที่พบบ่อย (Troubleshooting)

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| Login ไม่ได้: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" | ให้ Admin สร้างลิงก์รีเซ็ตรหัสผ่าน |
| เปิดลิงก์เชิญแล้วขึ้น "ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว" | ลิงก์ใช้ไปแล้วหรือหมดอายุ ให้ Admin สร้างลิงก์ใหม่ (สำหรับอีเมลที่มีบัญชีแล้ว ให้ใช้ลิงก์รีเซ็ต) |
| หลังใส่รหัสผ่านแล้วถูกขอรหัส 6 หลัก | บัญชีเปิด 2FA ไว้ ใช้รหัสจากแอป Authenticator ถ้าทำโทรศัพท์หาย ให้ Admin เปิด Supabase SQL Editor แล้วรัน `delete from auth.mfa_factors where user_id = (select id from auth.users where email = '<อีเมล>');` จากนั้นผู้ใช้ login ด้วยรหัสผ่านแล้วเปิด 2FA ใหม่ |
| ภาพไม่ขึ้นระหว่างประชุมนาน | ลิงก์ภาพมีอายุ 15 นาที ระบบขอลิงก์ใหม่ให้อัตโนมัติ ถ้ายังไม่ขึ้นให้ refresh หน้า |
| `npm install` ค้าง หรือเกิด error `EBUSY` บน Windows | ย้ายโค้ดออกจาก OneDrive (ดูหัวข้อ 1) |
| Supabase CLI ขึ้น error เรื่อง Docker | เปิด Docker Desktop ก่อนรัน `npx supabase start` |
