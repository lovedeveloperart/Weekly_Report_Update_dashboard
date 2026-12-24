'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { TotpStep } from './totp-step';

const enter = () => window.location.assign('/weekly');

export function LoginForm({ initialStep }: { initialStep: 'password' | 'totp' }) {
  const [step, setStep] = useState(initialStep);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const supabase = createBrowserSupabaseClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setBusy(false);
      setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      return;
    }
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
      setBusy(false);
      setStep('totp');
    } else enter();
  }

  if (step === 'totp') return <TotpStep onDone={enter} />;

  return (
    <form onSubmit={submit} className="space-y-3" method="post">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <div className="flex gap-2">
          <input id="password" name="password" type={reveal ? 'text' : 'password'} required autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="btn" onClick={() => setReveal(!reveal)} aria-label={reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}>
            {reveal ? <EyeOff size={15} strokeWidth={1.5} aria-hidden /> : <Eye size={15} strokeWidth={1.5} aria-hidden />}
          </button>
        </div>
      </div>
      {error ? <p role="alert" className="text-[12px] text-crit-ink">{error}</p> : null}
      <button className="btn btn-primary w-full" disabled={busy}>เข้าสู่ระบบ</button>
      <p className="caption">หากลืมรหัสผ่าน กรุณาติดต่อ Admin เพื่อรับลิงก์รีเซ็ต</p>
    </form>
  );
}
