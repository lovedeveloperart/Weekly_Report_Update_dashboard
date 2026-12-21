'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { MICROCOPY } from '@/lib/domain/glossary';
import { passwordSchema } from '@/lib/validation/schemas';
import { FieldError, inputClass, primaryButtonClass } from './auth-card';
import { TotpStep } from './totp-step';

export type AcceptInviteType = 'invite' | 'recovery';
type VerifyOtpFn = (args: { token_hash: string; type: EmailOtpType }) => Promise<{ error: { message: string } | null }>;
type UpdatePasswordFn = (password: string) => Promise<{ error: { message: string; code?: string } | null }>;

const defaultVerify: VerifyOtpFn = (args) => createBrowserSupabaseClient().auth.verifyOtp(args);
const defaultUpdatePassword: UpdatePasswordFn = (password) => createBrowserSupabaseClient().auth.updateUser({ password });

/**
 * Anti-prefetch activation (RF-1): rendering performs no verification, so link-preview bots and
 * Safe Links scanners cannot burn the single-use token. Only the explicit button click verifies.
 */
export function AcceptInviteCard({
  tokenHash,
  type,
  verifyOtpFn = defaultVerify,
  updatePasswordFn = defaultUpdatePassword,
}: {
  tokenHash: string | null;
  type: AcceptInviteType | null;
  verifyOtpFn?: VerifyOtpFn;
  updatePasswordFn?: UpdatePasswordFn;
}) {
  const router = useRouter();
  const [step, setStep] = useState<'confirm' | 'password' | 'totp' | 'invalid'>(tokenHash && type ? 'confirm' : 'invalid');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  async function confirmInvite() {
    if (!tokenHash || !type) return;
    setBusy(true);
    const { error: verifyError } = await verifyOtpFn({ token_hash: tokenHash, type });
    window.history.replaceState({}, '', '/auth/accept-invite');
    setBusy(false);
    setStep(verifyError ? 'invalid' : 'password');
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) return setError('รหัสผ่านต้องมีอย่างน้อย 12 ตัวอักษร');
    if (password !== confirm) return setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
    setBusy(true);
    const { error: updateError } = await updatePasswordFn(password);
    setBusy(false);
    if (updateError?.code === 'insufficient_aal') return setStep('totp');
    if (updateError) return setError('ตั้งรหัสผ่านไม่สำเร็จ กรุณาลองใหม่หรือติดต่อ Admin');
    router.replace('/weekly');
    router.refresh();
  }

  if (step === 'invalid') {
    return (
      <FieldError>ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว — กรุณาติดต่อ Admin เพื่อขอลิงก์ใหม่ทาง Teams หรือ LINE</FieldError>
    );
  }

  if (step === 'confirm') {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[15px] font-semibold leading-[1.4] text-ink-primary">
          {type === 'recovery' ? 'ตั้งรหัสผ่านใหม่' : 'ได้รับคำเชิญเข้าร่วม Cadence'}
        </h1>
        <p className="text-[13px] leading-[1.6] text-ink-secondary">
          กดปุ่มด้านล่างเพื่อยืนยันตัวตนและตั้งรหัสผ่าน ลิงก์นี้ใช้ได้ครั้งเดียว
        </p>
        <button type="button" onClick={confirmInvite} disabled={busy} className={primaryButtonClass}>
          {MICROCOPY.acceptInviteButton}
        </button>
      </div>
    );
  }

  if (step === 'totp') {
    return <TotpStep onVerified={() => setStep('password')} />;
  }

  const longEnough = password.length >= 12;
  return (
    <form onSubmit={savePassword} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="new-password" className="text-[13px] font-medium leading-[1.45] text-ink-secondary">
          รหัสผ่านใหม่
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
        <p className={`flex items-center gap-1.5 text-[12px] leading-[1.45] ${longEnough ? 'text-ok-ink' : 'text-ink-tertiary'}`}>
          <Check size={12} strokeWidth={1.5} aria-hidden="true" />
          อย่างน้อย 12 ตัวอักษร (<span className="font-mono tabular-nums">{password.length}</span>/12)
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="confirm-password" className="text-[13px] font-medium leading-[1.45] text-ink-secondary">
          ยืนยันรหัสผ่าน
        </label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={inputClass}
        />
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        ตั้งรหัสผ่าน
      </button>
    </form>
  );
}
