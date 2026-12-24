'use client';

import { LogOut } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export function SignOutButton() {
  async function signOut() {
    await createBrowserSupabaseClient().auth.signOut();
    window.location.assign('/login');
  }
  return (
    <button type="button" className="btn btn-sm" onClick={signOut}>
      <LogOut size={14} strokeWidth={1.5} aria-hidden />
      ออกจากระบบ
    </button>
  );
}
