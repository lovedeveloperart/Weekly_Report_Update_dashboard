'use client';

import { useState } from 'react';
import { MICROCOPY } from '@/lib/domain/glossary';
import { passwordSchema } from '@/lib/validation/schemas';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { TotpStep } from './totp-step';

export type LinkType = 'invite' | 'recovery';
type VerifyFn = (args: { token_hash: string; type: LinkType }) => Promise<{ error: unknown }>;

export function AcceptInviteCard({
  tokenHash,
  type,
  verifyOtpFn,
}: {
  tokenHash: string;
  type: LinkType;
  verifyOtpFn?: VerifyFn;
}) {
  // Nothing is verified until the click below: link previewers only ever GET this page (RF-1).
  const [step, setStep] = useState<'confirm' | 'totp' | 'password'>('confirm');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    setError('');
    const supabase = createBrowserSupabaseClient();
    const verify: VerifyFn = verifyOtpFn ?? ((args) => supabase.auth.verifyOtp(args));
    const result = await verify({ token_hash: tokenHash, type });
    if (result.error) {
      setBusy(false);
      setError('ลิงก์นี้ใช้ไปแล้วหรือหมดอายุ กรุณาติดต่อ Admin เพื่อขอลิงก์ใหม่');
      return;
    }
    window.history.replaceState({}, '', '/auth/accept-invite');
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setBusy(false);
    setStep(data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2' ? 'totp' : 'password');
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (password !== confirm) return setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
    setBusy(true);
    setError('');
    const { error: updateError } = await createBrowserSupabaseClient().auth.updateUser({ password });
    if (updateError) {
      setBusy(false);
      setError('บันทึกรหัสผ่านไม่สำเร็จ ลองรหัสผ่านอื่น หรือขอลิงก์ใหม่จาก Admin');
    } else window.location.assign('/weekly');
  }

  const alert = error ? <p role="alert" className="text-[12px] text-crit-ink">{error}</p> : null;

  if (step === 'totp') return <TotpStep onDone={() => setStep('password')} />;

  if (step === 'confirm') {
    return (
      <div className="space-y-3">
        <p className="leading-[1.6]">{type === 'invite' ? 'ได้รับคำเชิญเข้าร่วม Cadence' : 'ตั้งรหัสผ่านใหม่'}</p>
        {alert}
        <button type="button" className="btn btn-primary w-full" onClick={accept} disabled={busy}>{MICROCOPY.confirmInvite}</button>
      </div>
    );
  }

  return (
    <form onSubmit={savePassword} className="space-y-3">
      <div>
        <label className="label" htmlFor="new-password">รหัสผ่านใหม่ (อย่างน้อย 12 ตัวอักษร)</label>
        <input id="new-password" type="password" autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className={`caption mt-1 tabular-nums ${password.length >= 12 ? 'text-ok-ink' : ''}`}>{password.length}/12 ตัวอักษร</p>
      </div>
      <div>
        <label className="label" htmlFor="confirm-password">ยืนยันรหัสผ่าน</label>
        <input id="confirm-password" type="password" autoComplete="new-password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {alert}
      <button className="btn btn-primary w-full" disabled={busy}>บันทึกรหัสผ่านและเข้าใช้งาน</button>
      <p className="caption">เปิดใช้ 2FA ได้ภายหลังที่หน้าบัญชีของฉัน</p>
    </form>
  );
}
