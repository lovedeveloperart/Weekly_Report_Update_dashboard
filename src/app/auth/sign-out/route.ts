import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

async function signOut(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  const reason = request.nextUrl.searchParams.get('reason') === 'inactive' ? 'inactive' : 'signed_out';
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?reason=${reason}`;
  // 303 so a POST from the sign-out form becomes a GET of /login.
  return NextResponse.redirect(url, 303);
}

/** POST from the shell's sign-out button; GET only used by the layout for deactivated accounts. */
export const POST = signOut;
export const GET = signOut;
