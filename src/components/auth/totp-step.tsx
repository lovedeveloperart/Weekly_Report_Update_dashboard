'use client';

import { useState } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

/** Elevates an aal1 session to aal2 with the user's verified authenticator factor. */
export function TotpStep({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const supabase = createBrowserSupabaseClient();
    const { data } = await supabase.auth.mfa.listFactors();
    const factor = data?.totp[0];
    const result = factor
      ? await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
      : { error: new Error('no factor') };
    setBusy(false);
    if (result.error) setError('รหัสไม่ถูกต้องหรือหมดอายุ');
    else onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="label" htmlFor="totp">รหัส 6 หลักจาก Authenticator App</label>
      <input id="totp" className="input text-center font-mono text-[20px] tracking-[0.25em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      {error ? <p role="alert" className="text-[12px] text-crit-ink">{error}</p> : null}
      <button className="btn btn-primary w-full" disabled={busy || code.length !== 6}>ยืนยันรหัส 6 หลัก</button>
    </form>
  );
}
