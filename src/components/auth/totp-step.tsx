'use client';

import { useState } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { FieldError, inputClass, primaryButtonClass } from './auth-card';

/** Elevates an aal1 session to aal2 with the user's verified TOTP factor (blueprint §6.3). */
export function TotpStep({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createBrowserSupabaseClient();
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === 'verified');
    if (listError || !factor) {
      setBusy(false);
      setError('ไม่พบอุปกรณ์ยืนยันตัวตน กรุณาติดต่อ Admin');
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (verifyError) {
      setError('รหัส 6 หลักไม่ถูกต้องหรือหมดเวลา กรุณาลองใหม่');
      setCode('');
      return;
    }
    onVerified();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="totp" className="text-[13px] font-medium leading-[1.45] text-ink-secondary">
          รหัสจากแอป Authenticator
        </label>
        <input
          id="totp"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className={`${inputClass} h-11 text-center font-mono text-[20px] tracking-[0.25em] tabular-nums`}
        />
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <button type="submit" disabled={busy || code.length !== 6} className={primaryButtonClass}>
        ยืนยันรหัส 6 หลัก
      </button>
    </form>
  );
}
