import type { z } from 'zod';

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

export function invalid(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, error: 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง', fieldErrors };
}

/** Known RPC/trigger messages mapped to calm Thai copy. Raw database text never reaches the UI. */
const KNOWN: [RegExp, string][] = [
  [/headline must be at least/i, 'กรุณาเขียน Weekly Headline อย่างน้อย 5 ตัวอักษรก่อนเผยแพร่'],
  [/already published/i, 'สรุปสัปดาห์นี้เผยแพร่แล้ว'],
  [/current or immediately preceding/i, 'เตรียมสรุปได้เฉพาะสัปดาห์นี้หรือสัปดาห์ก่อนหน้าที่ยังไม่ปิดรอบ'],
  [/future ISO week/i, 'ยังเตรียมสรุปล่วงหน้าไม่ได้'],
  [/last active admin/i, 'ต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คน'],
  [/featured_deliverable_ids/i, 'เลือกภาพแนะนำได้เฉพาะชิ้นงานที่ผู้บริหารเห็นได้ในสัปดาห์นี้'],
  [/immutable|only allow editing/i, 'สรุปที่เผยแพร่แล้วแก้ไขได้เฉพาะ Headline ภาพแนะนำ และโน้ตภายในทีม'],
  [/archived workstream/i, 'Workstream นี้ถูกเก็บถาวรแล้ว'],
  [/inactive|is not active/i, 'รายการนี้ถูกปิดใช้งานแล้ว'],
  [/Cannot remove stage/i, 'ลบขั้นตอนที่ยังมี Distributor อยู่ไม่ได้'],
];

export function dbError(error: { message?: string; code?: string } | null | undefined): ActionResult<never> {
  const message = error?.message ?? '';
  for (const [re, copy] of KNOWN) if (re.test(message)) return { ok: false, error: copy };
  if (error?.code === '42501') return { ok: false, error: 'ไม่มีสิทธิ์ทำรายการนี้' };
  if (error?.code === '23505') return { ok: false, error: 'มีข้อมูลนี้อยู่แล้ว' };
  if (error?.code === '23514' || error?.code === '22023') return { ok: false, error: 'ข้อมูลไม่ตรงตามเงื่อนไขของระบบ' };
  return { ok: false, error: 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' };
}

/** RLS silently skips rows the caller may not change: treat "0 rows" as forbidden/not found. */
export const notAllowed: ActionResult<never> = { ok: false, error: 'ไม่พบรายการ หรือไม่มีสิทธิ์แก้ไข' };
