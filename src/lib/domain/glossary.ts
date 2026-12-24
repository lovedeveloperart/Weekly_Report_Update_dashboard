// Exact labels from workflows-and-seed-spec.md §3. No emoji anywhere.
export type Tone = 'accent' | 'ok' | 'warn' | 'crit' | 'neutral' | 'muted';

const s = (label: string, tone: Tone) => ({ label, tone });

export const STATUS_LABELS = {
  workstream: { active: s('Active', 'accent'), maintenance: s('Maintenance', 'neutral'), archived: s('Archived', 'muted') },
  health: { on_track: s('ปกติ · On Track', 'ok'), at_risk: s('เฝ้าระวัง · At Risk', 'warn'), blocked: s('ติดขัด · Blocked', 'crit') },
  milestone: { planned: s('วางแผนไว้', 'muted'), in_progress: s('กำลังทำ', 'warn'), completed: s('เสร็จแล้ว', 'ok') },
  task: {
    backlog: s('Backlog', 'muted'), todo: s('รอดำเนินการ', 'neutral'), in_progress: s('กำลังทำ', 'warn'),
    blocked: s('ติดปัญหา', 'crit'), done: s('เสร็จแล้ว', 'ok'),
  },
  category: {
    bug: s('ข้อผิดพลาดระบบ (Bug)', 'neutral'), data_quality: s('คุณภาพข้อมูล', 'neutral'),
    dependency: s('รอหน่วยงานอื่น', 'neutral'), scope_change: s('ปรับขอบเขตงาน', 'neutral'),
  },
  severity: { low: s('Low', 'neutral'), medium: s('Medium', 'accent'), high: s('High', 'warn'), critical: s('Critical', 'crit') },
  issue: { open: s('เปิดอยู่', 'crit'), in_progress: s('กำลังแก้', 'warn'), resolved: s('แก้ไขแล้ว', 'ok') },
  routine: {
    pending: s('ยังไม่ทำ', 'neutral'), completed: s('เรียบร้อย', 'ok'),
    completed_with_issues: s('เสร็จ (มีประเด็น)', 'warn'), skipped: s('ข้ามรอบ', 'muted'),
  },
  reconciliation: { not_checked: s('รอตรวจ', 'neutral'), matched: s('Matched', 'ok'), mismatch: s('Mismatch', 'crit') },
  snapshot: { draft: s('Draft (ยังไม่เผยแพร่)', 'warn'), published: s('Published', 'ok') },
  action_item: { open: s('รอติดตาม', 'warn'), done: s('ดำเนินการแล้ว', 'ok') },
} as const;

export type StatusDomain = keyof typeof STATUS_LABELS;

export const NAV_LABELS = {
  weekly: { href: '/weekly', label: 'สรุปรายสัปดาห์', title: 'Weekly Review · สรุปความคืบหน้ารายสัปดาห์' },
  workstreams: { href: '/workstreams', label: 'โปรเจกต์งาน', title: 'Workstreams · ภาพรวมโปรเจกต์ทั้งหมด' },
  deliverables: { href: '/deliverables', label: 'คลังภาพชิ้นงาน', title: 'Deliverables · หลักฐานและภาพหน้าจอความคืบหน้า' },
  blockers: { href: '/blockers', label: 'ประเด็นติดขัด & ติดตาม', title: 'Blockers & Action Items · ปัญหาติดขัดและรายการติดตาม' },
  settings: { href: '/settings', label: 'ตั้งค่า & ทีมงาน', title: 'Settings & Team · จัดการสิทธิ์และการตั้งค่าระบบ' },
} as const;

export const ROLE_LABELS = {
  admin: 'Admin (Owner)',
  editor: 'Editor (ทีมงาน / BA)',
  manager: 'Manager',
  head_of_procurement: 'Head of Procurement',
} as const;

export const MICROCOPY = {
  executiveView: 'Executive View',
  operationalView: 'Operational View',
  meetingMode: 'Meeting Mode',
  exitMeetingMode: 'ออกจาก Meeting Mode',
  maskOn: 'ซ่อนชื่อ (Alias)',
  maskOff: 'แสดงชื่อจริง',
  exportPdf: 'ส่งออก PDF',
  liveChip: 'Live · สัปดาห์นี้',
  internal: 'ภายในทีม',
  leadership: 'ผู้บริหารเห็นได้',
  prepareDraft: 'เตรียมสรุปรอบสัปดาห์',
  refreshDraft: 'อัปเดตข้อมูลล่าสุดเข้า Draft',
  publish: 'เผยแพร่และปิดรอบสัปดาห์',
  editPublished: 'แก้ไขหมายเหตุหลังเผยแพร่',
  cloneCycle: 'เริ่มรอบไตรมาสถัดไป',
  followupFlag: 'แท็กเป็นรายการติดตาม (Action Item)',
  inviteMember: 'สร้างลิงก์เชิญสมาชิกใหม่',
  copyInvite: 'คัดลอกลิงก์เชิญชวน',
  resetLink: 'สร้างลิงก์รีเซ็ตรหัสผ่าน',
  copyReset: 'คัดลอกลิงก์รีเซ็ต',
  confirmInvite: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน',
  noPublished: 'ยังไม่มีสรุปรอบสัปดาห์ที่เผยแพร่ — กำลังแสดงข้อมูลความคืบหน้าปัจจุบัน (Live)',
  noActionItems: 'ไม่มีรายการติดตามค้างอยู่จากสัปดาห์ก่อน',
  noBlockers: 'ไม่มีปัญหาติดขัดเปิดอยู่ในขณะนี้',
  noDeliverables: 'ยังไม่มีภาพชิ้นงานในสัปดาห์นี้ — ลากไฟล์มาวาง หรือกด Ctrl+V เพื่อวางภาพหน้าจอและเบลอข้อมูลสำคัญก่อนอัปโหลด',
  emptyBacklog: 'ยังไม่มีรายการใน Backlog — เพิ่มแผนงานระยะถัดไปไว้ที่นี่โดยไม่ถูกนับเป็นงานค้างประจำสัปดาห์',
  meetingDraft: 'โหมดนำเสนอ (ฉบับร่าง) · ซ่อนโน้ตภายในทีมและปุ่มแก้ไขทั้งหมดแล้ว',
  imagePurged: 'ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว',
  supabasePaused: 'ฐานข้อมูลอยู่ระหว่างพักการใช้งานชั่วคราว (Free Tier 7 วัน) — กรุณาให้ Owner กด Resume Project ในหน้า Supabase Dashboard (ใช้เวลา ~1 นาที)',
  redactNotice: 'ระบบจะเซ็นเซอร์และบีบอัดภาพบนเครื่องของคุณก่อนส่งขึ้นคลาวด์เสมอ ภาพต้นฉบับที่ยังไม่เซ็นเซอร์จะไม่ถูกอัปโหลด',
} as const;

export const formatCarryOverPill = (n: number) => `ค้าง ${n}W`;
export const formatBlockerAge = (days: number) => (days <= 0 ? 'เปิดวันนี้' : `ค้าง ${days} วัน`);
