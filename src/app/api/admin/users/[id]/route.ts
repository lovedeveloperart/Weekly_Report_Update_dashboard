import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { json, requireAdmin } from '@/lib/supabase/admin-guard';

const patch = z
  .object({
    role: z.enum(['admin', 'editor', 'viewer']),
    viewer_tier: z.enum(['manager', 'head_of_procurement']).nullable(),
    default_view: z.enum(['executive', 'operational']),
    is_active: z.boolean(),
  })
  .partial()
  .strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireAdmin();
  if (!caller.ok) return caller.denied;
  const { id } = await params;

  const parsed = patch.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid request' }, 400);

  // Written with the admin's own session so the "last active admin" trigger applies.
  const { data, error } = await caller.supabase.from('profiles').update(parsed.data).eq('id', id).select('id');
  if (error) return json({ error: 'ไม่สามารถเปลี่ยนได้ (ต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คน และ viewer ต้องมี tier)' }, 409);
  if (!data?.length) return json({ error: 'not found' }, 404);

  if (parsed.data.is_active !== undefined) {
    const { error: banError } = await createAdminSupabaseClient().auth.admin.updateUserById(id, {
      ban_duration: parsed.data.is_active ? 'none' : '876000h',
    });
    if (banError) return json({ error: 'อัปเดตสถานะแล้ว แต่ยกเลิก session ไม่สำเร็จ กรุณาลองอีกครั้ง' }, 502);
  }
  return json({ ok: true });
}
