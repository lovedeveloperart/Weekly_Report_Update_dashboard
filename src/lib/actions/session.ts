import { createServerSupabaseClient } from '@/lib/supabase/server';

/** User-scoped client plus the caller id for server actions; null when the session is gone. */
export async function actionSession() {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? { supabase, userId: data.user.id } : null;
}

export const SIGNED_OUT = { ok: false as const, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };
