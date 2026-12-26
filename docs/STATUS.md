# สถานะงาน (2026-12-24)

Task 1–16 ใน `plans/2026-12-21-cadence-implementation-plan.md` ทำครบและทดสอบกับ Supabase local แล้ว
Deploy (2026-12-27): สร้างตารางและข้อมูลตัวอย่างบน Supabase cloud แล้ว (migration ถึง `...000007`)
ยังเหลือตั้งค่า Auth, สร้าง Admin และเชื่อม Vercel (ดู `deployment-runbook.md`)

## งานค้าง

กติกาแบ่งงานอยู่ใน `AGENTS.md` งานที่คนละเจ้าของทำพร้อมกันได้

| งาน | เจ้าของ |
|---|---|
| เปลี่ยนรหัสผ่านในหน้าบัญชีต้องถามรหัสเดิม | Claude |
| บันทึกคอมเมนต์ + action item ใน transaction เดียว (RPC ใหม่) | Claude |
| Admin เข้า `/weekly` แล้วไปที่ Draft ที่ค้าง แทนที่จะลง Live เสมอ | Claude |
| Icon rail 64px ช่วง 1024–1279px (`app-shell.tsx`) | Gemini |
| ป้ายเตือนวันประชุมในหน้า Weekly Review | Gemini (อาจต้องขอ prop วันประชุมจาก Claude) |
| เรียงลำดับ Workstream ด้วยการลากวาง โดยคงปุ่มขึ้น/ลงไว้ | Gemini |
