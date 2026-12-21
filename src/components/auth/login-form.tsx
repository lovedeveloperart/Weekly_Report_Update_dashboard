'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { FieldError, inputClass, primaryButtonClass } from './auth-card';
import { TotpStep } from './totp-step';

type Step = 'checking' | 'password' | 'totp';

/** Email + password sign-in with an in-place TOTP step when a factor is enrolled. No OTP, no magic link. */
export function LoginForm({ notice }: { notice?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const enterApp = () => {
    router.replace('/weekly');
    router.refresh();
  };

  async function routeBySession() {
    const supabase = createBrowserSupabaseClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!data || !data.currentLevel) return setStep('password');
    if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') return setStep('totp');
    const { data: user } = await supabase.auth.getUser();
    if (user.user) return enterApp();
    setStep('password');
  }

  useEffect(() => {
    void routeBySession();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createBrowserSupabaseClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signInError) {
      setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
      return;
    }
    await routeBySession();
  }

  if (step === 'checking') return <div className="skeleton h-[168px]" aria-busy="true" />;
  if (step === 'totp') return <TotpStep onVerified={enterApp} />;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {notice ? <FieldError>{notice}</FieldError> : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-[13px] font-medium leading-[1.45] text-ink-secondary">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-[13px] font-medium leading-[1.45] text-ink-secondary">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            type={reveal ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${inputClass} pr-10`}
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="absolute inset-y-0 right-0 grid w-9 place-items-center text-ink-secondary hover:text-ink-primary"
          >
            {reveal ? <EyeOff size={16} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={16} strokeWidth={1.5} aria-hidden="true" />}
            <span className="sr-only">{reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}</span>
          </button>
        </div>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        เข้าสู่ระบบ
      </button>
      <p className="text-[12px] leading-[1.45] text-ink-tertiary">หากลืมรหัสผ่าน กรุณาติดต่อ Admin เพื่อรับลิงก์รีเซ็ต</p>
    </form>
  );
}
