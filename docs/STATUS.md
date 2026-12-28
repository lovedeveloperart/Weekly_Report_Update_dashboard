# สถานะงาน (2026-12-28)

Task 1–16 ใน `plans/2026-12-21-cadence-implementation-plan.md` ทำครบและทดสอบกับ Supabase local แล้ว
Deploy (2026-12-27): ออนไลน์บน Vercel + Supabase cloud แล้ว (migration ถึง `...000008`, มี Admin แล้ว, ข้อมูลตัวอย่างเท่านั้น)
push เข้า `main` = deploy production อัตโนมัติ ส่วน migration ใหม่ต้องรันบน Supabase เองก่อน

## งานค้าง

กติกาแบ่งงานอยู่ใน `AGENTS.md` งานที่คนละเจ้าของทำพร้อมกันได้

| งาน | เจ้าของ |
|---|---|
| ป้ายเตือนวันประชุมในหน้า Weekly Review | Gemini (prop `meetingDay?: number` ใน `WeeklyReviewProps` พร้อมใช้แล้ว: 1=จันทร์..7=อาทิตย์) |

## เสร็จแล้ว (2026-12-28, merge จาก `gemini/ui-redesign`)

- UI redesign แบบ soft-rounded พร้อม motion ใหม่
- Icon rail 64px ช่วง 1024–1279px
- เรียงลำดับ Workstream ด้วยการลากวาง โดยคงปุ่มขึ้น/ลงไว้
- ข้อควรระวัง: animation ที่ใช้ `transform` บนกล่องที่มี Modal อยู่ข้างใน ต้องใช้ `backwards` ไม่ใช่ `both` ไม่อย่างนั้น Modal จะไม่เต็มจอ

## ตัดสินใจแล้ว

- Admin/Editor เข้า `/weekly` แล้วลงที่ Live เสมอ (Owner ยืนยัน 2026-12-27) เปิด Draft จากแถบเลือกสัปดาห์
