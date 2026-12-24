import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { activationUrl, json, requireAdmin } from '@/lib/supabase/admin-guard';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireAdmin();
  if (!caller.ok) return caller.denied;
  const { id } = await params;

  const { data: profile } = await caller.supabase.from('profiles').select('email, is_active').eq('id', id).maybeSingle();
  if (!profile) return json({ error: 'not found' }, 404);
  if (!profile.is_active) return json({ error: 'บัญชีถูกปิดใช้งานอยู่' }, 409);

  const { data, error } = await createAdminSupabaseClient().auth.admin.generateLink({ type: 'recovery', email: profile.email });
  if (error) return json({ error: 'สร้างลิงก์รีเซ็ตไม่สำเร็จ' }, 500);
  return json({ activationUrl: activationUrl(data.properties.hashed_token, 'recovery') });
}
