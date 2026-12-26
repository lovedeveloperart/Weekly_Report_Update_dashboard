# สถานะงาน (2026-12-24)

Task 1–16 ใน `plans/2026-12-21-cadence-implementation-plan.md` ทำครบและทดสอบกับ Supabase local แล้ว
Deploy (2026-12-27): ออนไลน์บน Vercel + Supabase cloud แล้ว (migration ถึง `...000008`, มี Admin แล้ว, ข้อมูลตัวอย่างเท่านั้น)
push เข้า `main` = deploy production อัตโนมัติ ส่วน migration ใหม่ต้องรันบน Supabase เองก่อน

## งานค้าง

กติกาแบ่งงานอยู่ใน `AGENTS.md` งานที่คนละเจ้าของทำพร้อมกันได้

| งาน | เจ้าของ |
|---|---|
| Icon rail 64px ช่วง 1024–1279px (`app-shell.tsx`) | Gemini |
| ป้ายเตือนวันประชุมในหน้า Weekly Review | Gemini (อาจต้องขอ prop วันประชุมจาก Claude) |
| เรียงลำดับ Workstream ด้วยการลากวาง โดยคงปุ่มขึ้น/ลงไว้ | Gemini |

## ตัดสินใจแล้ว

- Admin/Editor เข้า `/weekly` แล้วลงที่ Live เสมอ (Owner ยืนยัน 2026-12-27) เปิด Draft จากแถบเลือกสัปดาห์
