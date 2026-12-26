'use client';

import { useState } from 'react';
import { SignOutButton } from '@/components/auth/sign-out-button';
import { ActionError } from '@/components/ui/action-error';
import { EditorialCard } from '@/components/ui/editorial-card';
import { updateOwnProfileAction } from '@/lib/actions/settings';
import { useAction } from '@/lib/client/use-action';
import { MICROCOPY } from '@/lib/domain/glossary';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { passwordSchema } from '@/lib/validation/schemas';
import type { ViewMode } from '@/types/database';

export function AccountForms({ fullName, defaultView }: { fullName: string; defaultView: ViewMode }) {
  const [name, setName] = useState(fullName);
  const [view, setView] = useState(defaultView);
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const { run, error, pending } = useAction();

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) return setPasswordMessage(parsed.error.issues[0].message);
    const { error: updateError } = await createBrowserSupabaseClient().auth.updateUser({ password, current_password: currentPassword });
    if (updateError) return setPasswordMessage(updateError.code === 'current_password_invalid' ? 'รหัสผ่านปัจจุบันไม่ถูกต้อง' : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    setPasswordMessage('เปลี่ยนรหัสผ่านแล้ว');
    setCurrentPassword('');
    setPassword('');
  }

  return (
    <>
      <EditorialCard title="โปรไฟล์" actions={<SignOutButton />}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setMessage(''); run(() => updateOwnProfileAction({ full_name: name, default_view: view }), () => setMessage('บันทึกแล้ว')); }}>
          <label className="block"><span className="label">ชื่อ-นามสกุล</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block"><span className="label">มุมมองเริ่มต้น</span>
            <select className="input" value={view} onChange={(e) => setView(e.target.value as ViewMode)}>
              <option value="executive">{MICROCOPY.executiveView}</option>
              <option value="operational">{MICROCOPY.operationalView}</option>
            </select>
          </label>
          <ActionError message={error} />
          <button className="btn btn-primary" disabled={pending}>บันทึก</button>
          {message ? <span role="status" className="caption ml-2 text-ok-ink">{message}</span> : null}
        </form>
      </EditorialCard>
      <EditorialCard title="เปลี่ยนรหัสผ่าน">
        <form className="space-y-3" onSubmit={changePassword}>
          <label className="block"><span className="label">รหัสผ่านปัจจุบัน</span><input className="input" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label>
          <label className="block"><span className="label">รหัสผ่านใหม่ (อย่างน้อย 12 ตัวอักษร)</span><input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button className="btn">เปลี่ยนรหัสผ่าน</button>
          {passwordMessage ? <span role="status" className="caption ml-2">{passwordMessage}</span> : null}
        </form>
      </EditorialCard>
    </>
  );
}
