import { requireActiveAdmin } from '@/lib/auth/guards';
import { activationUrl, jsonNoStore } from '@/lib/http';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

/** Zero-SMTP password reset: returns a one-time anti-prefetch recovery link (blueprint §6.2 step 4). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const caller = await requireActiveAdmin();
  if (caller instanceof Response) return caller;
  const { id } = await params;

  const { data: profile } = await caller.supabase.from('profiles').select('email, is_active').eq('id', id).maybeSingle();
  if (!profile) return jsonNoStore({ error: 'not_found' }, 404);
  if (!profile.is_active) return jsonNoStore({ error: 'inactive_user' }, 409);

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: profile.email });
  if (error || !data.properties?.hashed_token) return jsonNoStore({ error: 'reset_failed' }, 502);
  return jsonNoStore({ activationUrl: activationUrl(data.properties.hashed_token, 'recovery') });
}
