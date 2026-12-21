'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { ViewMode } from '@/types/database';
import { updateOwnProfileAction } from '@/lib/actions/settings';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { passwordSchema } from '@/lib/validation/schemas';
import { STATUS_LABELS } from '@/lib/domain/glossary';
import { Button } from '@/components/ui/button';
import { EditorialCard } from '@/components/ui/editorial-card';
import { ErrorBanner, Field, inputClass } from '@/components/ui/field';

export function OwnProfileForm({ fullName, defaultView, email, roleLabel }: { fullName: string; defaultView: ViewMode; email: string; roleLabel: string }) {
  const router = useRouter();
  const [name, setName] = useState(fullName);
  const [view, setView] = useState<ViewMode>(defaultView);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <EditorialCard eyebrow="Profile" title="ข้อมูลของฉัน">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await updateOwnProfileAction({ full_name: name, default_view: view });
            setMsg(res.ok ? { ok: true, text: 'บันทึกแล้ว' } : { ok: false, text: res.error });
            if (res.ok) router.refresh();
          });
        }}
      >
        <p className="text-[13px] leading-[1.55] text-ink-secondary">
          {email} · {roleLabel}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ชื่อที่แสดง" htmlFor="me-name">
            <input id="me-name" className={inputClass} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="มุมมองเริ่มต้น" htmlFor="me-view">
            <select id="me-view" className={inputClass} value={view} onChange={(e) => setView(e.target.value as ViewMode)}>
              <option value="operational">{STATUS_LABELS.view.operational}</option>
              <option value="executive">{STATUS_LABELS.view.executive}</option>
            </select>
          </Field>
        </div>
        {msg && !msg.ok ? <ErrorBanner>{msg.text}</ErrorBanner> : null}
        <div className="flex items-center justify-end gap-3">
          {msg?.ok ? <span className="text-[12.5px] text-ok-ink">{msg.text}</span> : null}
          <Button type="submit" variant="primary" disabled={pending || !name.trim()}>
            บันทึก
          </Button>
        </div>
      </form>
    </EditorialCard>
  );
}

export function ChangePasswordForm() {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!passwordSchema.safeParse(pw).success) return setMsg({ ok: false, text: 'รหัสผ่านต้องมีอย่างน้อย 12 ตัวอักษร' });
    if (pw !== confirm) return setMsg({ ok: false, text: 'รหัสผ่านทั้งสองช่องไม่ตรงกัน' });
    setBusy(true);
    const { error } = await createBrowserSupabaseClient().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) {
      return setMsg({
        ok: false,
        text: error.code === 'insufficient_aal' ? 'กรุณาเข้าสู่ระบบด้วยรหัส 6 หลักก่อนเปลี่ยนรหัสผ่าน' : 'เปลี่ยนรหัสผ่านไม่สำเร็จ กรุณาลองใหม่',
      });
    }
    setPw('');
    setConfirm('');
    setMsg({ ok: true, text: 'เปลี่ยนรหัสผ่านแล้ว' });
  }

  return (
    <EditorialCard eyebrow="Password" title="เปลี่ยนรหัสผ่าน">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="รหัสผ่านใหม่" htmlFor="pw-new" hint="อย่างน้อย 12 ตัวอักษร">
            <input id="pw-new" type="password" autoComplete="new-password" className={inputClass} value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="ยืนยันรหัสผ่าน" htmlFor="pw-confirm">
            <input id="pw-confirm" type="password" autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
        {msg && !msg.ok ? <ErrorBanner>{msg.text}</ErrorBanner> : null}
        <div className="flex items-center justify-end gap-3">
          {msg?.ok ? <span className="text-[12.5px] text-ok-ink">{msg.text}</span> : null}
          <Button type="submit" variant="primary" disabled={busy}>
            เปลี่ยนรหัสผ่าน
          </Button>
        </div>
      </form>
    </EditorialCard>
  );
}
