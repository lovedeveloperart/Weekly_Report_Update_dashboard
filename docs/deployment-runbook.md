# Cadence — Deployment & Operations Runbook

คู่มือสำหรับ Owner ใช้บริการฟรี 2 บัญชีเท่านั้น: **Supabase Free** + **Vercel Hobby** (ไม่ต้องผูกบัตรเครดิต)

> ตรวจเงื่อนไข Free tier ล่าสุดของทั้งสองบริการก่อนใช้งานจริง โดยเฉพาะข้อกำหนดของ Vercel Hobby ที่จำกัดการใช้งานเชิงพาณิชย์

## 1. สร้าง Supabase project

1. สร้าง project ใหม่ที่ https://supabase.com/dashboard (เลือก region Singapore)
2. **Authentication → Sign In / Providers**
   - `Allow new users to sign up` = **OFF**
   - Email provider = **ON**, `Confirm email` = **ON**
   - `Minimum password length` = **12**
   - `Require current password` เมื่อเปลี่ยนรหัสผ่าน = **ON** (ไม่กระทบลิงก์เชิญและลิงก์รีเซ็ต)
   - Custom SMTP = **ไม่ตั้งค่า** (ระบบไม่ส่งอีเมลใดๆ)
3. **Authentication → Multi-Factor** เปิด TOTP (enroll + verify)

## 2. สร้างตาราง

```bash
npm ci
```

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <project-ref>
```

```bash
npx supabase db push
```

ใส่ข้อมูลเริ่มต้น (ไม่บังคับ): เปิด `supabase/seed.sql` แล้วรันใน **SQL Editor** ของ Supabase

## 3. ตั้งค่า env และสร้าง Admin คนแรก

สร้างไฟล์ `.env.local` จาก `.env.example` (ห้าม commit) ค่า key อยู่ที่ **Project Settings → API**

สร้าง Admin คนแรก (รันครั้งเดียว):

```bash
BOOTSTRAP_EMAIL='you@example.com' BOOTSTRAP_PASSWORD='<อย่างน้อย 12 ตัว>' BOOTSTRAP_NAME='ชื่อของคุณ' npm run bootstrap-admin
```

บน Windows PowerShell ให้ตั้งค่า `$env:BOOTSTRAP_EMAIL` ฯลฯ ก่อน แล้วรัน `npm run bootstrap-admin`

## 4. Deploy บน Vercel

1. Import GitHub repo ที่ https://vercel.com/new (Framework: Next.js)
2. ใส่ Environment Variables:

| ชื่อ | ค่า |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key (**ห้าม**ขึ้นต้นด้วย `NEXT_PUBLIC_`) |
| `NEXT_PUBLIC_APP_URL` | URL จริงของแอป เช่น `https://cadence-xxx.vercel.app` |

3. Deploy แล้วลอง login ด้วย Admin

### 4B. ทางเลือก: Deploy บน Netlify (ใช้แทนข้อ 4)

1. https://app.netlify.com → **Add new project → Import an existing project → GitHub** แล้วเลือก repo
2. **Branch to deploy** เลือก branch ที่มีโค้ดแอป (ถ้ายังไม่ merge เข้า `main`)
3. ค่า build อ่านจาก `netlify.toml` ไม่ต้องกรอกเอง
4. ใส่ Environment Variables 4 ตัวตามตารางข้อ 4 โดยตั้ง "Contains secret values" เฉพาะ `SUPABASE_SERVICE_ROLE_KEY`
5. Deploy ครั้งแรก คัดลอก URL ที่ได้ไปใส่ `NEXT_PUBLIC_APP_URL` แล้ว **Trigger deploy** ใหม่อีกครั้ง
6. ทดสอบ: login, เปิด `/weekly`, สร้างลิงก์เชิญ, อัปโหลดภาพ, ส่งออก PDF

> ทดสอบแล้วแค่ขั้น build ด้วย Netlify CLI ในเครื่อง ยังไม่เคยรันจริงบน Netlify ให้ตรวจเงื่อนไขและโควตาแพ็กเกจฟรีก่อนใช้งาน

## 5. เชิญสมาชิก / รีเซ็ตรหัสผ่าน

`ตั้งค่า & ทีมงาน` → กรอกข้อมูล → `สร้างลิงก์เชิญสมาชิกใหม่` → คัดลอกลิงก์ส่งทาง Teams/LINE
ลิงก์ใช้ได้ครั้งเดียวและมีอายุจำกัด ถ้าหมดอายุให้กด `สร้างลิงก์รีเซ็ตรหัสผ่าน`

## 6. Supabase พักโปรเจกต์ (ไม่มีการใช้งาน ~7 วัน)

อาการ: หน้าเว็บแจ้งว่าฐานข้อมูลพักการใช้งาน
แก้: เข้า Supabase Dashboard → เลือก project → **Restore / Resume** รอสักครู่แล้ว refresh
ก่อนหยุดยาว (สงกรานต์ / ปีใหม่) ให้ดาวน์โหลด JSON backup ไว้

## 7. Backup

`ตั้งค่า & ทีมงาน` → `ดาวน์โหลด JSON backup` เก็บข้อมูลทุกตาราง (ไม่รวมไฟล์ภาพ)
ไฟล์นี้มีโน้ตภายในทีมและชื่อจริง Distributor ให้เก็บในที่ปลอดภัย

## 8. พัฒนาในเครื่อง (Windows)

- Clone ไว้ **นอก OneDrive** เช่น `D:\dev\cadence` (OneDrive lock ไฟล์ใน `node_modules/` และ `.next/`)
- ต้องมี Node.js 22 และ Docker Desktop

```bash
npx supabase start
```

```bash
npm run dev
```

`test:e2e` ต้องรันกับ database local ที่เพิ่ง reset และสร้าง Admin แล้ว (`npx supabase db reset`, `npm run bootstrap-admin`, `npm run build`) ถ้าแก้ `supabase/config.jsonc` ต้อง `npx supabase stop` แล้ว `start` ใหม่ ค่าจึงมีผล

ตรวจก่อน push: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:db`, `npm run test:e2e`

## 9. ข้อจำกัดที่ทราบ

- 2FA เป็นทางเลือกต่อบัญชี แนะนำให้ Admin/Editor เปิดใช้ เมื่อเปิดแล้ว ทั้งแอปและฐานข้อมูลบังคับ `aal2`
- ถ้าทำมือถือ/แอป Authenticator หาย: Owner เข้า Supabase **SQL Editor** ดูรายการก่อนด้วย
  `select f.id, u.email, f.status from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = '<email>';`
  แล้วลบเฉพาะแถวนั้นด้วย `delete from auth.mfa_factors where id = '<id>';` จากนั้นให้ผู้ใช้ login และเปิด 2FA ใหม่
- Alias Mask ใน Print PDF แทนชื่อจริงในข้อความอิสระให้ด้วย แต่บนหน้าจอ (รวม Meeting Mode) ซ่อนเฉพาะช่องชื่อ Distributor ไม่ควรพิมพ์ชื่อจริงลงในหมายเหตุ
- ข้อมูลการเงินต้องไม่ถูกบันทึกในระบบ ช่องข้อความอิสระ (หมายเหตุ, คอมเมนต์) ไม่มีตัวกรองอัตโนมัติ
