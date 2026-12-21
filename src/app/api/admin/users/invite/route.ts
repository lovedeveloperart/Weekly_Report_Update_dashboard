import { requireActiveAdmin } from '@/lib/auth/guards';
import { activationUrl, jsonNoStore, readJson } from '@/lib/http';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { inviteUserSchema } from '@/lib/validation/schemas';

/**
 * Zero-SMTP invite (blueprint §6.2): creates the auth user without sending email and returns an
 * app-hosted anti-prefetch link for the admin to paste into Teams/LINE. The link is never logged.
 */
export async function POST(req: Request): Promise<Response> {
  const caller = await requireActiveAdmin();
  if (caller instanceof Response) return caller;

  const parsed = inviteUserSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonNoStore({ error: 'invalid_request', issues: parsed.error.issues.map((i) => i.message) }, 400);
  const { email, full_name, role } = parsed.data;
  const viewer_tier = role === 'viewer' ? (parsed.data.viewer_tier ?? null) : null;

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email, options: { data: { full_name } } });
  if (error || !data.user || !data.properties?.hashed_token) {
    const exists = error?.code === 'email_exists' || /already been registered/i.test(error?.message ?? '');
    return jsonNoStore({ error: exists ? 'email_exists' : 'invite_failed' }, exists ? 409 : 502);
  }

  // Profile written by the admin's own (RLS) client so DB role rules apply to the caller.
  const { error: profileError } = await caller.supabase.from('profiles').upsert(
    {
      id: data.user.id,
      email,
      full_name,
      role,
      viewer_tier,
      default_view: viewer_tier === 'head_of_procurement' ? 'executive' : 'operational',
      is_active: true,
    },
    { onConflict: 'id' },
  );
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return jsonNoStore({ error: 'profile_failed' }, 500);
  }

  return jsonNoStore({ userId: data.user.id, activationUrl: activationUrl(data.properties.hashed_token, 'invite') }, 201);
}
