'use client';

import { Copy } from 'lucide-react';
import { useContext, useState } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { ActionError } from '@/components/ui/action-error';
import { EditorialCard } from '@/components/ui/editorial-card';
import { Modal } from '@/components/ui/modal';
import { MICROCOPY, ROLE_LABELS } from '@/lib/domain/glossary';
import type { ProfileRow, UserRole, ViewerTier } from '@/types/database';

type Link = { url: string; type: 'invite' | 'recovery' };

// useRouter() throws without an App Router (unit tests), so only refresh when one is mounted.
function useRefresh() {
  const router = useContext(AppRouterContext);
  return () => router?.refresh();
}

export function TeamManagementPanel({ initialProfiles, currentAdminId }: { initialProfiles: ProfileRow[]; currentAdminId: string }) {
  const refresh = useRefresh();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [tier, setTier] = useState<ViewerTier>('manager');
  const [link, setLink] = useState<Link | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'ทำรายการไม่สำเร็จ');
      return data as { activationUrl?: string };
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    const data = await call('/api/admin/users/invite', 'POST', { email, full_name: name, role, viewer_tier: role === 'viewer' ? tier : null });
    if (!data?.activationUrl) return;
    setLink({ url: data.activationUrl, type: 'invite' });
    setCopied(false);
    setEmail('');
    setName('');
    refresh();
  }

  async function reset(id: string) {
    const data = await call(`/api/admin/users/${id}/reset-link`, 'POST');
    if (data?.activationUrl) {
      setLink({ url: data.activationUrl, type: 'recovery' });
      setCopied(false);
    }
  }

  async function setActive(p: ProfileRow) {
    if (p.is_active && !window.confirm(`ปิดการใช้งานบัญชี ${p.full_name} ?`)) return;
    if (await call(`/api/admin/users/${p.id}`, 'PATCH', { is_active: !p.is_active })) refresh();
  }

  const activeAdmins = initialProfiles.filter((p) => p.role === 'admin' && p.is_active).length;

  return (
    <EditorialCard title="ทีมงานและสิทธิ์">
      <form onSubmit={invite} className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">อีเมล</span><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label><span className="label">ชื่อ-นามสกุล</span><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span className="label">Role</span>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="viewer">Viewer</option>
            <option value="editor">{ROLE_LABELS.editor}</option>
            <option value="admin">{ROLE_LABELS.admin}</option>
          </select>
        </label>
        {role === 'viewer' ? (
          <label><span className="label">Viewer Tier</span>
            <select className="input" value={tier} onChange={(e) => setTier(e.target.value as ViewerTier)}>
              <option value="manager">{ROLE_LABELS.manager}</option>
              <option value="head_of_procurement">{ROLE_LABELS.head_of_procurement}</option>
            </select>
          </label>
        ) : <span />}
        <div className="sm:col-span-2"><button className="btn btn-primary" disabled={busy}>{MICROCOPY.inviteMember}</button></div>
      </form>
      <div className="mt-2"><ActionError message={error} /></div>

      {initialProfiles.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead><tr><th>ชื่อ</th><th>Email</th><th>สิทธิ์</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
            <tbody>
              {initialProfiles.map((p) => (
                <tr key={p.id}>
                  <td>{p.full_name}</td>
                  <td className="break-all">{p.email}</td>
                  <td>{ROLE_LABELS[p.role === 'viewer' ? (p.viewer_tier ?? 'manager') : p.role]}</td>
                  <td>{p.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'}</td>
                  <td className="space-x-1 whitespace-nowrap">
                    <button type="button" className="btn btn-sm" disabled={busy || !p.is_active} onClick={() => reset(p.id)}>{MICROCOPY.resetLink}</button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={busy || (p.is_active && p.role === 'admin' && (activeAdmins <= 1 || p.id === currentAdminId))}
                      onClick={() => setActive(p)}
                    >
                      {p.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {link ? (
        <Modal title={link.type === 'invite' ? 'ลิงก์เชิญชวน' : 'ลิงก์รีเซ็ตรหัสผ่าน'} onClose={() => setLink(null)}>
          <p className="break-all rounded-[6px] bg-subtle p-3 font-mono text-[12px]">{link.url}</p>
          <p className="caption mt-2">คัดลอกลิงก์ใช้ครั้งเดียวนี้ส่งให้สมาชิกผ่าน Teams หรือ LINE (ลิงก์จะไม่แสดงซ้ำหลังปิดหน้าต่าง)</p>
          <button
            type="button"
            className="btn btn-primary mt-3"
            onClick={async () => { await navigator.clipboard.writeText(link.url); setCopied(true); }}
          >
            <Copy size={14} strokeWidth={1.5} aria-hidden />
            {copied ? 'คัดลอกแล้ว' : link.type === 'invite' ? MICROCOPY.copyInvite : MICROCOPY.copyReset}
          </button>
        </Modal>
      ) : null}
    </EditorialCard>
  );
}
