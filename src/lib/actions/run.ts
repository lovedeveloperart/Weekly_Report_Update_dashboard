import 'server-only';
import { revalidatePath } from 'next/cache';
import { ZodError } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

type Client = Awaited<ReturnType<typeof createServerSupabaseClient>>;

/** Thrown for messages that are safe to show the user as they are. */
export class UserError extends Error {}

const CODES: Record<string, string> = {
  '42501': 'คุณไม่มีสิทธิ์ทำรายการนี้',
  '22023': 'ข้อมูลไม่ถูกต้องหรือทำรายการนี้ในสถานะปัจจุบันไม่ได้',
  '23505': 'มีข้อมูลนี้อยู่แล้ว หรือสัปดาห์นี้เผยแพร่ไปแล้ว',
  '23514': 'ข้อมูลไม่ผ่านเงื่อนไขของระบบ',
};

/** Runs a mutation as the signed-in user (RLS decides) and never leaks raw database errors. */
export async function runAction<T = null>(fn: (supabase: Client, userId: string) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'กรุณาเข้าสู่ระบบใหม่' };
    const data = await fn(supabase, user.id);
    revalidatePath('/', 'layout');
    return { ok: true, data };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof ZodError) return { ok: false, error: error.issues[0].message };
    const code = (error as { code?: string }).code;
    console.error('action failed', code ?? error);
    return { ok: false, error: (code && CODES[code]) || 'บันทึกไม่สำเร็จ กรุณาลองใหม่' };
  }
}

/** Unwraps a write and fails when RLS silently matched zero rows. */
export function written<T>({ data, error }: { data: T[] | null; error: unknown }): T {
  if (error) throw error;
  if (!data?.length) throw new UserError('ไม่พบรายการ หรือคุณไม่มีสิทธิ์แก้ไข');
  return data[0];
}

/** Keeps only the keys the caller actually sent, so schema defaults never overwrite on update. */
export function onlySent<T extends object>(parsed: T, input: object): Partial<T> {
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => key in input)) as Partial<T>;
}
