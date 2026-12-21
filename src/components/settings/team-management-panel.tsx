'use client';

import { useState } from 'react';
import { KeyRound, UserPlus } from 'lucide-react';
import type { Profile, UserRole, ViewMode, ViewerTier } from '@/types/database';
import { MICROCOPY, STATUS_LABELS } from '@/lib/domain/glossary';
import { Button } from '@/components/ui/button';
import { EditorialCard } from '@/components/ui/editorial-card';
import { ErrorBanner, Field, compactInputClass, inputClass } from '@/components/ui/field';
import { cx } from '@/components/ui/tone';
import { CopyLinkModal } from './copy-link-modal';

export type TeamProfile = Pick<Profile, 'id' | 'email' | 'full_name' | 'role' | 'viewer_tier' | 'default_view' | 'is_active'>;

const ERRORS: Record<string, string> = {
  email_exists: 'อีเมลนี้มีบัญชีอยู่แล้ว — ใช้ปุ่มสร้างลิงก์รีเซ็ตรหัสผ่านแทน',
  last_admin: 'ต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คน',
  invalid_request: 'ข้อมูลไม่ครบหรือไม่ถูกต้อง',
  invalid_role_tier: 'Viewer ต้องเลือกระดับ และบทบาทอื่นต้องไม่มีระดับ',
  inactive_user: 'บัญชีนี้ถูกปิดใช้งานอยู่ ให้เปิดใช้งานก่อนสร้างลิงก์รีเซ็ต',
};

async function callApi(url: string, method: 'POST' | 'PATCH', body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, data, error: res.ok ? null : (ERRORS[String(data.error)] ?? 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่') };
}

/**
 * Invite-only team management (Option A): invites and password resets produce one-time app links that
 * the admin copies into Teams or LINE. Nothing is emailed.
 */
export function TeamManagementPanel({ initialProfiles, currentAdminId }: { initialProfiles: TeamProfile[]; currentAdminId: string }) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [tier, setTier] = useState<ViewerTier>('manager');
  const [link, setLink] = useState<{ url: string; kind: 'invite' | 'recovery' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeAdmins = profiles.filter((p) => p.role === 'admin' && p.is_active).length;
  const isLastAdmin = (p: TeamProfile) => p.role === 'admin' && p.is_active && activeAdmins <= 1;

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = { email: email.trim(), full_name: fullName.trim(), role, viewer_tier: role === 'viewer' ? tier : null };
    const res = await callApi('/api/admin/users/invite', 'POST', body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setProfiles((ps) => [
      ...ps,
      {
        id: String(res.data.userId),
        email: body.email.toLowerCase(),
        full_name: body.full_name,
        role,
        viewer_tier: body.viewer_tier,
        default_view: body.viewer_tier === 'head_of_procurement' ? 'executive' : 'operational',
        is_active: true,
      },
    ]);
    setLink({ url: String(res.data.activationUrl), kind: 'invite' });
    setEmail('');
    setFullName('');
  }

  async function patch(p: TeamProfile, change: Partial<Pick<TeamProfile, 'role' | 'viewer_tier' | 'default_view' | 'is_active'>>) {
    setError(null);
    const res = await callApi(`/api/admin/users/${p.id}`, 'PATCH', change);
    if (!res.ok) return setError(res.error);
    const updated = res.data.profile as Partial<TeamProfile>;
    setProfiles((ps) => ps.map((x) => (x.id === p.id ? { ...x, ...updated } : x)));
  }

  async function resetLink(p: TeamProfile) {
    setError(null);
    const res = await callApi(`/api/admin/users/${p.id}/reset-link`, 'POST');
    if (!res.ok) return setError(res.error);
    setLink({ url: String(res.data.activationUrl), kind: 'recovery' });
  }

  return (
    <div className="flex flex-col gap-5">
      <EditorialCard eyebrow="Invite" title="เชิญสมาชิกใหม่ (Invite-Only)">
        <form onSubmit={invite} className="grid gap-3 sm:grid-cols-2">
          <Field label="อีเมล" htmlFor="inv-email">
            <input id="inv-email" type="email" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="ชื่อ-นามสกุล" htmlFor="inv-name">
            <input id="inv-name" required className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="บทบาท" htmlFor="inv-role">
            <select id="inv-role" className={inputClass} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              {(['viewer', 'editor', 'admin'] as const).map((r) => (
                <option key={r} value={r}>
                  {STATUS_LABELS.role[r]}
                </option>
              ))}
            </select>
          </Field>
          {role === 'viewer' ? (
            <Field label="ระดับผู้ดู (Viewer Tier)" htmlFor="inv-tier" hint="Head of Procurement เริ่มต้นที่ Executive View">
              <select id="inv-tier" className={inputClass} value={tier} onChange={(e) => setTier(e.target.value as ViewerTier)}>
                <option value="manager">{STATUS_LABELS.viewerTier.manager}</option>
                <option value="head_of_procurement">{STATUS_LABELS.viewerTier.head_of_procurement}</option>
              </select>
            </Field>
          ) : (
            <div />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <p className="max-w-[60ch] text-[12px] leading-[1.5] text-ink-tertiary">{MICROCOPY.inviteLinkHelp}</p>
            <Button type="submit" variant="primary" disabled={busy}>
              <UserPlus size={15} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.createInviteLink}
            </Button>
          </div>
        </form>
      </EditorialCard>

      {error ? <ErrorBanner>{error}</ErrorBanner> : null}

      <EditorialCard eyebrow="Team" title="สมาชิกและสิทธิ์" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead className="bg-subtle">
              <tr className="h-9 border-b border-border-default text-[11px] font-semibold text-ink-secondary">
                <th className="px-3.5">สมาชิก</th>
                <th className="px-3.5">บทบาท</th>
                <th className="px-3.5">มุมมองเริ่มต้น</th>
                <th className="px-3.5">สถานะ</th>
                <th className="px-3.5">รหัสผ่าน</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => {
                const locked = isLastAdmin(p);
                const roleValue = p.role === 'viewer' ? `viewer:${p.viewer_tier}` : p.role;
                return (
                  <tr key={p.id} aria-label={p.full_name} className={cx('border-b border-border-subtle', !p.is_active && 'text-ink-tertiary')}>
                    <td className="px-3.5 py-2.5">
                      <span className="block text-[13.5px] font-medium leading-[1.45] text-ink-primary">
                        {p.full_name}
                        {p.id === currentAdminId ? <span className="ml-1.5 text-[12px] font-normal text-ink-tertiary">(คุณ)</span> : null}
                      </span>
                      <span className="block text-[12px] leading-[1.45] text-ink-tertiary">{p.email}</span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <select
                        aria-label={`บทบาทของ ${p.full_name}`}
                        className={compactInputClass}
                        value={roleValue}
                        disabled={locked}
                        title={locked ? 'ต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คน' : undefined}
                        onChange={(e) => {
                          const [r, t] = e.target.value.split(':') as [UserRole, ViewerTier | undefined];
                          void patch(p, { role: r, viewer_tier: r === 'viewer' ? (t ?? 'manager') : null });
                        }}
                      >
                        <option value="admin">{STATUS_LABELS.role.admin}</option>
                        <option value="editor">{STATUS_LABELS.role.editor}</option>
                        <option value="viewer:manager">Viewer · {STATUS_LABELS.viewerTier.manager}</option>
                        <option value="viewer:head_of_procurement">Viewer · {STATUS_LABELS.viewerTier.head_of_procurement}</option>
                      </select>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <select
                        aria-label={`มุมมองเริ่มต้นของ ${p.full_name}`}
                        className={compactInputClass}
                        value={p.default_view}
                        onChange={(e) => void patch(p, { default_view: e.target.value as ViewMode })}
                      >
                        <option value="operational">{STATUS_LABELS.view.operational}</option>
                        <option value="executive">{STATUS_LABELS.view.executive}</option>
                      </select>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <label className="flex items-center gap-2 text-[13px] leading-[1.45]">
                        <input
                          type="checkbox"
                          checked={p.is_active}
                          disabled={locked}
                          onChange={(e) => {
                            if (!e.target.checked && !window.confirm(`ปิดการใช้งาน ${p.full_name}? ผู้ใช้จะออกจากระบบและเข้าถึงข้อมูลไม่ได้ทันที`)) return;
                            void patch(p, { is_active: e.target.checked });
                          }}
                          className="accent-[var(--accent-primary)]"
                        />
                        {p.is_active ? 'ใช้งานอยู่' : 'ปิดใช้งาน'}
                      </label>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Button size="sm" disabled={!p.is_active} onClick={() => resetLink(p)}>
                        <KeyRound size={14} strokeWidth={1.5} aria-hidden="true" /> {MICROCOPY.createResetLink}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </EditorialCard>

      {link ? (
        <CopyLinkModal
          title={link.kind === 'invite' ? 'ลิงก์เชิญใช้ครั้งเดียว' : 'ลิงก์รีเซ็ตรหัสผ่านใช้ครั้งเดียว'}
          url={link.url}
          help={link.kind === 'invite' ? MICROCOPY.inviteLinkHelp : MICROCOPY.resetLinkHelp}
          copyLabel={link.kind === 'invite' ? MICROCOPY.copyInviteLink : MICROCOPY.copyResetLink}
          onClose={() => setLink(null)}
        />
      ) : null}
    </div>
  );
}
