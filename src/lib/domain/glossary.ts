/**
 * Thai + English UI copy, pinned verbatim from workflows-and-seed-spec.md §3. Zero emoji by rule:
 * icons are Lucide components chosen in the UI layer.
 */
export type Tone = 'botanical' | 'ochre' | 'brick' | 'accent' | 'neutral' | 'muted';

export const NAV_LABELS = {
  weekly: { href: '/weekly', label: 'สรุปรายสัปดาห์', title: 'Weekly Review · สรุปความคืบหน้ารายสัปดาห์' },
  workstreams: { href: '/workstreams', label: 'โปรเจกต์งาน', title: 'Workstreams · ภาพรวมโปรเจกต์ทั้งหมด' },
  deliverables: { href: '/deliverables', label: 'คลังภาพชิ้นงาน', title: 'Deliverables · หลักฐานและภาพหน้าจอความคืบหน้า' },
  blockers: { href: '/blockers', label: 'ประเด็นติดขัด & ติดตาม', title: 'Blockers & Action Items · ปัญหาติดขัดและรายการติดตาม' },
  settings: { href: '/settings', label: 'ตั้งค่า & ทีมงาน', title: 'Settings & Team · จัดการสิทธิ์และการตั้งค่าระบบ' },
} as const;

export const STATUS_LABELS = {
  workstreamStatus: { active: 'Active', maintenance: 'Maintenance', archived: 'Archived' },
  health: { on_track: 'ปกติ · On Track', at_risk: 'เฝ้าระวัง · At Risk', blocked: 'ติดขัด · Blocked' },
  milestone: { planned: 'วางแผนไว้', in_progress: 'กำลังทำ', completed: 'เสร็จแล้ว' },
  task: { backlog: 'Backlog', todo: 'รอดำเนินการ', in_progress: 'กำลังทำ', blocked: 'ติดปัญหา', done: 'เสร็จแล้ว' },
  issueCategory: {
    bug: 'ข้อผิดพลาดระบบ (Bug)',
    data_quality: 'คุณภาพข้อมูล',
    dependency: 'รอหน่วยงานอื่น',
    scope_change: 'ปรับขอบเขตงาน',
  },
  issueSeverity: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
  issue: { open: 'เปิดอยู่', in_progress: 'กำลังแก้', resolved: 'แก้ไขแล้ว' },
  routine: { pending: 'ยังไม่ทำ', completed: 'เรียบร้อย', completed_with_issues: 'เสร็จ (มีประเด็น)', skipped: 'ข้ามรอบ' },
  reconciliation: { not_checked: 'รอตรวจ', matched: 'Matched', mismatch: 'Mismatch' },
  snapshot: { draft: 'Draft (ยังไม่เผยแพร่)', published: 'Published' },
  actionItem: { open: 'รอติดตาม', done: 'ดำเนินการแล้ว' },
  visibilityBadge: { team_internal: 'Internal', leadership_visible: 'Leadership' },
  visibilityForm: { team_internal: 'ภายในทีม', leadership_visible: 'ผู้บริหารเห็นได้' },
  role: { admin: 'Admin (Owner)', editor: 'Editor (ทีมงาน / BA)', viewer: 'Viewer' },
  viewerTier: { manager: 'Manager', head_of_procurement: 'Head of Procurement' },
  view: { executive: 'Executive View', operational: 'Operational View' },
} as const;

export const STATUS_TONES = {
  workstreamStatus: { active: 'accent', maintenance: 'neutral', archived: 'muted' },
  health: { on_track: 'botanical', at_risk: 'ochre', blocked: 'brick' },
  milestone: { planned: 'muted', in_progress: 'ochre', completed: 'botanical' },
  task: { backlog: 'muted', todo: 'neutral', in_progress: 'ochre', blocked: 'brick', done: 'botanical' },
  issueSeverity: { low: 'neutral', medium: 'accent', high: 'ochre', critical: 'brick' },
  issue: { open: 'brick', in_progress: 'ochre', resolved: 'botanical' },
  routine: { pending: 'neutral', completed: 'botanical', completed_with_issues: 'ochre', skipped: 'muted' },
  reconciliation: { not_checked: 'neutral', matched: 'botanical', mismatch: 'brick' },
  snapshot: { draft: 'ochre', published: 'botanical' },
  actionItem: { open: 'ochre', done: 'botanical' },
} as const satisfies Record<string, Record<string, Tone>>;

export const MICROCOPY = {
  liveChip: 'Live · สัปดาห์นี้',
  liveChipHelp: 'ข้อมูลปัจจุบันของสัปดาห์ที่กำลังทำงานอยู่',
  executiveHelp: 'มุมมองผู้บริหาร — ภาพรวม สถานะ ภาพชิ้นงาน และประเด็นสำคัญ',
  operationalHelp: 'มุมมองปฏิบัติการ — งานย่อย งานค้าง Routine และ Cycle Matrix ครบถ้วน',
  meetingModeOn: 'Meeting Mode',
  meetingModeOff: 'ออกจาก Meeting Mode',
  meetingModeHelp: 'โหมดนำเสนอประชุม — ซ่อนโน้ตภายในและปุ่มแก้ไขทั้งหมดอัตโนมัติ (คีย์ลัด M / Esc)',
  maskAliasesOn: 'ซ่อนชื่อ (Alias)',
  maskAliasesOnHelp: 'แสดงเฉพาะรหัส Alias เช่น DIST-01 เพื่อความปลอดภัยขณะนำเสนอ (คีย์ลัด A)',
  maskAliasesOff: 'แสดงชื่อจริง',
  maskAliasesOffHelp: 'แสดงชื่อ Distributor พร้อมรหัส Alias กำกับ',
  exportPdf: 'ส่งออก PDF',
  exportPdfHelp: 'สร้างเอกสาร Weekly Brief (A4 แนวนอน) สำหรับส่งต่อทาง Teams/อีเมล',
  internalHelp: 'เห็นเฉพาะ Owner และ BA — ซ่อนจาก Viewer, Meeting Mode และ Print PDF',
  leadershipHelp: 'แสดงในมุมมอง Manager, Head of Procurement และเอกสารสรุป',
  // Actions (§3.4)
  prepareDraft: 'เตรียมสรุปรอบสัปดาห์',
  refreshDraft: 'อัปเดตข้อมูลล่าสุดเข้า Draft',
  refreshDraftHelp: 'ดึงความคืบหน้าล่าสุดโดยไม่ลบข้อความ Headline และโน้ตที่พิมพ์ไว้',
  publishWeek: 'เผยแพร่และปิดรอบสัปดาห์',
  editPublishedNotes: 'แก้ไขหมายเหตุหลังเผยแพร่',
  editPublishedNotesHelp:
    'แก้ไขได้เฉพาะหัวข้อสรุป (Headline) ภาพแนะนำ และโน้ตภายในทีม โดยข้อมูลสถิติและรายการงานที่บันทึกไว้จะคงเดิมและไม่นับค้างซ้ำ',
  cloneNextQuarter: 'เริ่มรอบไตรมาสถัดไป',
  uploadDeliverable: 'อัปโหลดภาพชิ้นงาน',
  pasteImage: 'วางภาพ (Ctrl+V)',
  blurRegion: 'เบลอบางส่วน',
  solidMask: 'ปิดทึบ',
  clearBoxes: 'ล้างกรอบ',
  saveRedacted: 'บันทึกภาพที่เซ็นเซอร์แล้ว',
  redactNotice: 'ระบบจะเซ็นเซอร์และบีบอัดภาพบนเครื่องของคุณก่อนส่งขึ้นคลาวด์เสมอ ภาพต้นฉบับที่ยังไม่เซ็นเซอร์จะไม่ถูกอัปโหลด',
  followupFlag: 'แท็กเป็นรายการติดตาม (Action Item)',
  followupFlagHelp: 'สร้างรายการติดตามอัตโนมัติและแสดงในแบนเนอร์สัปดาห์ถัดไปจนกว่าทีมจะปิดรายการ',
  createInviteLink: 'สร้างลิงก์เชิญสมาชิกใหม่',
  copyInviteLink: 'คัดลอกลิงก์เชิญชวน',
  inviteLinkHelp:
    'คัดลอกลิงก์ใช้ครั้งเดียวนี้ส่งให้สมาชิกผ่าน Teams หรือ LINE (ปลอดภัยจากตัวพรีวิวลิงก์ — ลิงก์จะไม่แสดงซ้ำหลังปิดหน้าต่าง)',
  createResetLink: 'สร้างลิงก์รีเซ็ตรหัสผ่าน',
  copyResetLink: 'คัดลอกลิงก์รีเซ็ต',
  resetLinkHelp: 'ส่งลิงก์ใช้ครั้งเดียวนี้ให้สมาชิกทาง Teams หรือ LINE เพื่อตั้งรหัสผ่านใหม่ (อย่างน้อย 12 ตัวอักษร)',
  acceptInviteButton: 'ยืนยันการเข้าร่วมและตั้งรหัสผ่าน',
  // Empty states & notices (§3.5)
  noPublishedFallback: 'ยังไม่มีสรุปรอบสัปดาห์ที่เผยแพร่ — กำลังแสดงข้อมูลความคืบหน้าปัจจุบัน (Live)',
  noOpenFollowups: 'ไม่มีรายการติดตามค้างอยู่จากสัปดาห์ก่อน',
  noOpenBlockers: 'ไม่มีปัญหาติดขัดเปิดอยู่ในขณะนี้',
  noDeliverables: 'ยังไม่มีภาพชิ้นงานในสัปดาห์นี้ — ลากไฟล์มาวาง หรือกด Ctrl+V เพื่อวางภาพหน้าจอและเบลอข้อมูลสำคัญก่อนอัปโหลด',
  emptyBacklog: 'ยังไม่มีรายการใน Backlog — เพิ่มแผนงานระยะถัดไปไว้ที่นี่โดยไม่ถูกนับเป็นงานค้างประจำสัปดาห์',
  meetingModeDraftBanner: 'โหมดนำเสนอ (ฉบับร่าง) · ซ่อนโน้ตภายในทีมและปุ่มแก้ไขทั้งหมดแล้ว',
  imageDeleted: 'ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว',
  supabasePaused:
    'ฐานข้อมูลอยู่ระหว่างพักการใช้งานชั่วคราว (Free Tier 7 วัน) — กรุณาให้ Owner กด Resume Project ในหน้า Supabase Dashboard (ใช้เวลา ~1 นาที)',
  followupBannerTitle: 'ติดตามจากสัปดาห์ก่อน',
  confidentialityTag: 'เอกสารภายใน — ห้ามเผยแพร่ภายนอก · Internal Use Only',
  aliasMaskedIndicator: 'โหมดปกปิดชื่อคู่ค้า (Alias Masked)',
} as const;

/** `กำลังดูสรุปรอบล่าสุด ({week_key}) · เผยแพร่เมื่อ {date}` */
export const viewerLatestPublishedNotice = (weekKey: string, date: string) =>
  `กำลังดูสรุปรอบล่าสุด (${weekKey}) · เผยแพร่เมื่อ ${date}`;
/** `กำลังดูข้อมูลสดสัปดาห์ {week_key} (ยังไม่ปิดรอบสรุป)` */
export const viewerLiveNotice = (weekKey: string) => `กำลังดูข้อมูลสดสัปดาห์ ${weekKey} (ยังไม่ปิดรอบสรุป)`;
export const waitingOnChip = (waitingOn: string) => `รอ: ${waitingOn}`;
export const publishConfirmTitle = (weekKey: string) => `ยืนยันเผยแพร่สรุป ${weekKey}`;
export const publishConfirmBody = (done: number, carry: number, issues: number) =>
  `ปิดงาน ${done} รายการ · ยกยอดงานค้าง ${carry} รายการ (+1 สัปดาห์) · ปัญหาเปิดอยู่ ${issues} รายการ · เมื่อเผยแพร่แล้วข้อมูลสรุปจะถูกบันทึกถาวรสำหรับดูย้อนหลัง และเปิดให้ Manager และ Head of Procurement เข้าดูได้ทันที`;

/** `ค้าง {n}W` pill (1W neutral, 2W ochre, >=3W brick); `null` when nothing carried over. */
export function formatCarryOverPill(n: number): { label: string; tooltip: string; tone: Tone } | null {
  if (n < 1) return null;
  return { label: `ค้าง ${n}W`, tooltip: `ค้างมา ${n} สัปดาห์`, tone: n >= 3 ? 'brick' : n === 2 ? 'ochre' : 'neutral' };
}

/** `เปิดวันนี้` / `ค้าง {n} วัน` (0–2 neutral, 3–6 ochre, >=7 brick). */
export function formatBlockerAge(days: number): { label: string; tone: Tone } {
  const tone: Tone = days >= 7 ? 'brick' : days >= 3 ? 'ochre' : 'neutral';
  return { label: days <= 0 ? 'เปิดวันนี้' : `ค้าง ${days} วัน`, tone };
}
