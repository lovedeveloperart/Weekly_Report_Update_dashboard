import { z } from 'zod';
import { requireActiveAdmin } from '@/lib/auth/guards';
import { jsonNoStore, readJson } from '@/lib/http';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const patchSchema = z
  .object({
    full_name: z.string().trim().min(1).max(120).optional(),
    role: z.enum(['admin', 'editor', 'viewer']).optional(),
    viewer_tier: z.enum(['manager', 'head_of_procurement']).nullable().optional(),
    default_view: z.enum(['operational', 'executive']).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((p) => Object.keys(p).length > 0, { message: 'empty_patch' });

/**
 * PATCH role / tier / default view / active flag. The update runs through the admin's RLS client so the
 * DB guards still apply (e.g. the last active admin cannot be demoted or deactivated). Deactivation also
 * bans the auth user, which invalidates refresh tokens (blueprint §6.1 step 3).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const caller = await requireActiveAdmin();
  if (caller instanceof Response) return caller;
  const { id } = await params;

  const parsed = patchSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonNoStore({ error: 'invalid_request' }, 400);
  const patch = { ...parsed.data };
  if (patch.role && patch.role !== 'viewer') patch.viewer_tier = null;

  const { data, error } = await caller.supabase.from('profiles').update(patch).eq('id', id).select('id, role, viewer_tier, default_view, is_active').maybeSingle();
  if (error) {
    const lastAdmin = /last active admin/i.test(error.message);
    const badTier = error.code === '23514';
    return jsonNoStore({ error: lastAdmin ? 'last_admin' : badTier ? 'invalid_role_tier' : 'update_failed' }, lastAdmin || badTier ? 409 : 500);
  }
  if (!data) return jsonNoStore({ error: 'not_found' }, 404);

  if (patch.is_active !== undefined) {
    const admin = createAdminSupabaseClient();
    const { error: banError } = await admin.auth.admin.updateUserById(id, { ban_duration: patch.is_active ? 'none' : '876000h' });
    if (banError) return jsonNoStore({ error: 'ban_sync_failed', profile: data }, 502);
  }
  return jsonNoStore({ profile: data });
}
