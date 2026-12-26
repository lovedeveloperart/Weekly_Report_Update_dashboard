# สถานะงาน (2026-12-24)

Task 1–16 ใน `plans/2026-12-21-cadence-implementation-plan.md` ทำครบและทดสอบกับ Supabase local แล้ว
Deploy (2026-12-27): ออนไลน์บน Vercel + Supabase cloud แล้ว (migration ถึง `...000007`, มี Admin แล้ว, ข้อมูลตัวอย่างเท่านั้น)
push เข้า `main` = deploy production อัตโนมัติ ส่วน migration ใหม่ต้องรันบน Supabase เองก่อน

เสร็จบน branch แต่**ยังไม่ขึ้น production**: migration `...000008` และค่า `Require current password` ใน Supabase
ต้องรัน migration ก่อน merge เข้า `main` ไม่อย่างนั้นจะส่งคอมเมนต์ไม่ได้

## งานค้าง

กติกาแบ่งงานอยู่ใน `AGENTS.md` งานที่คนละเจ้าของทำพร้อมกันได้

| งาน | เจ้าของ |
|---|---|
| Admin เข้า `/weekly` แล้วไปที่ Draft ที่ค้าง แทนที่จะลง Live เสมอ (**รอ Owner ตัดสินใจ**: ขัดกับ HANDOFF ข้อ 2.4) | Claude |
| Icon rail 64px ช่วง 1024–1279px (`app-shell.tsx`) | Gemini |
| ป้ายเตือนวันประชุมในหน้า Weekly Review | Gemini (อาจต้องขอ prop วันประชุมจาก Claude) |
| เรียงลำดับ Workstream ด้วยการลากวาง โดยคงปุ่มขึ้น/ลงไว้ | Gemini |
