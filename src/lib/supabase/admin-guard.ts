import 'server-only';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from './server';

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** Verifies the caller with their own session before any service-role work. */
type Caller =
  | { ok: false; denied: NextResponse }
  | { ok: true; supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>; userId: string };

export async function requireAdmin(): Promise<Caller> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, denied: json({ error: 'unauthorized' }, 401) };
  const { data } = await supabase.from('profiles').select('role, is_active').eq('id', user.id).maybeSingle();
  if (data?.role !== 'admin' || !data.is_active) return { ok: false, denied: json({ error: 'forbidden' }, 403) };
  return { ok: true, supabase, userId: user.id };
}

/** App-hosted link: Supabase's raw action_link would be consumed by Teams/LINE previewers. */
export function activationUrl(tokenHash: string, type: 'invite' | 'recovery'): string {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (!base) throw new Error('Missing env NEXT_PUBLIC_APP_URL');
  return `${base.replace(/\/$/, '')}/auth/accept-invite?token_hash=${encodeURIComponent(tokenHash)}&type=${type}`;
}
