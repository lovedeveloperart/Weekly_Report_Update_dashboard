/* eslint-disable @next/next/no-img-element -- QR code is an inline data URI */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { ActionError } from '@/components/ui/action-error';
import { EditorialCard } from '@/components/ui/editorial-card';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export function TotpMfaCard() {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrolment, setEnrolment] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data } = await createBrowserSupabaseClient().auth.mfa.listFactors();
    setFactorId(data?.totp[0]?.id ?? null);
  }, []);
  useEffect(() => void load(), [load]);

  async function enroll() {
    setError('');
    const mfa = createBrowserSupabaseClient().auth.mfa;
    // An abandoned, unverified factor would block a new one with the same name.
    const { data: existing } = await mfa.listFactors();
    for (const f of existing?.all ?? []) if (f.status !== 'verified') await mfa.unenroll({ factorId: f.id });
    const { data, error: enrollError } = await mfa.enroll({ factorType: 'totp' });
    if (enrollError || !data) return setError('เริ่มตั้งค่า 2FA ไม่สำเร็จ');
    setEnrolment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const { error: verifyError } = await createBrowserSupabaseClient().auth.mfa.challengeAndVerify({ factorId: enrolment!.id, code });
    if (verifyError) return setError('รหัสไม่ถูกต้อง');
    setEnrolment(null);
    setCode('');
    setError('');
    await load();
  }

  async function remove() {
    if (!window.confirm('ปิดการใช้ 2FA ?')) return;
    const { error: removeError } = await createBrowserSupabaseClient().auth.mfa.unenroll({ factorId: factorId! });
    if (removeError) return setError('ปิด 2FA ไม่สำเร็จ');
    await load();
  }

  return (
    <EditorialCard title="2FA (Authenticator App)">
      {factorId ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-ok-ink">เปิดใช้งานแล้ว</span>
          <button type="button" className="btn btn-sm btn-danger" onClick={remove}>ปิดการใช้ 2FA</button>
        </div>
      ) : enrolment ? (
        <form onSubmit={verify} className="space-y-3">
          <p>สแกน QR ด้วย Microsoft Authenticator หรือ Google Authenticator</p>
          <img src={enrolment.qr} alt="QR code สำหรับตั้งค่า 2FA" className="size-44" />
          <p className="caption break-all font-mono">{enrolment.secret}</p>
          <label className="block"><span className="label">รหัส 6 หลัก</span><input className="input !w-40 font-mono" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
          <button className="btn btn-primary btn-sm" disabled={code.length !== 6}>ยืนยันและเปิดใช้</button>
        </form>
      ) : (
        <button type="button" className="btn" onClick={enroll}>เปิดใช้งาน 2FA</button>
      )}
      <div className="mt-2"><ActionError message={error} /></div>
    </EditorialCard>
  );
}
