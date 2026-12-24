import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { activationUrl, json, requireAdmin } from '@/lib/supabase/admin-guard';
import { inviteUserSchema } from '@/lib/validation/schemas';

export async function POST(request: Request) {
  const caller = await requireAdmin();
  if (!caller.ok) return caller.denied;

  const parsed = inviteUserSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400);
  const { email, full_name, role, viewer_tier } = parsed.data;

  const admin = createAdminSupabaseClient();
  // generateLink creates the auth user and returns the token without sending any email.
  const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email, options: { data: { full_name } } });
  if (error || !data.user) return json({ error: 'สร้างลิงก์เชิญไม่สำเร็จ (อีเมลนี้อาจมีบัญชีแล้ว ใช้ลิงก์รีเซ็ตแทน)' }, 409);

  const { error: profileError } = await admin.from('profiles').upsert({
    id: data.user.id,
    email,
    full_name,
    role,
    viewer_tier,
    default_view: viewer_tier === 'head_of_procurement' ? 'executive' : 'operational',
    is_active: true,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return json({ error: 'บันทึกโปรไฟล์ไม่สำเร็จ' }, 500);
  }
  return json({ userId: data.user.id, activationUrl: activationUrl(data.properties.hashed_token, 'invite') });
}
