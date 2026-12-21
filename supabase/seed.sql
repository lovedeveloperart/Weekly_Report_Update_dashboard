-- =============================================================================
-- Cadence Starter Seed Data (Idempotent & Strictly Non-Confidential)
-- =============================================================================
-- Safe to run on a fresh database before OR after initial admin bootstrap, and
-- safe to re-run multiple times without duplicating rows or overwriting edits.
--
-- Privacy Guarantees:
--   - ZERO real company vendor or distributor names (uses DIST-01..DIST-10)
--   - ZERO financial/baht amounts, PO values, sales totals, or rebate rates
--   - ZERO personal emails or secrets
--   - ZERO binary screenshot files or dead external URLs (0 starter deliverables)
--
-- Dynamic Week Anchoring:
--   All ISO Mon-Sun week keys (curr_week, prev_week, prev_week_2, prev_week_3)
--   are computed dynamically in Asia/Bangkok (UTC+07:00) using IYYY-"W"IW.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  -- Dynamic Bangkok ISO week boundaries
  v_curr_week_start    date        := date_trunc('week', now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_curr_week_key      text        := to_char(v_curr_week_start, 'IYYY-"W"IW');

  v_prev_week_start    date        := v_curr_week_start - 7;
  v_prev_week_end      date        := v_prev_week_start + 6;
  v_prev_week_key      text        := to_char(v_prev_week_start, 'IYYY-"W"IW');
  v_prev_cutoff_at     timestamptz := ((v_prev_week_end + 1)::timestamp AT TIME ZONE 'Asia/Bangkok') - interval '1 millisecond';
  v_prev_published_at  timestamptz := ((v_prev_week_start + 4) + time '16:30:00') AT TIME ZONE 'Asia/Bangkok';

  v_prev2_week_start   date        := v_curr_week_start - 14;
  v_prev2_week_key     text        := to_char(v_prev2_week_start, 'IYYY-"W"IW');
  v_prev3_week_start   date        := v_curr_week_start - 21;
  v_prev3_week_key     text        := to_char(v_prev3_week_start, 'IYYY-"W"IW');

  -- Optional existing admin profile (NULL-safe if seed runs before admin bootstrap)
  v_owner_id           uuid;
  v_owner_name         text;

  -- Deterministic Seed UUIDs (RFC-4122 v4 format)
  v_ws_procurement     constant uuid := '10000000-0000-4000-8000-000000000001';
  v_ws_partnership     constant uuid := '10000000-0000-4000-8000-000000000002';
  v_ws_it_asset        constant uuid := '10000000-0000-4000-8000-000000000003';
  v_ws_subcontract     constant uuid := '10000000-0000-4000-8000-000000000004';

  -- Milestones (11)
  v_ms_proc_1          constant uuid := '20000000-0000-4000-8000-000000000001';
  v_ms_proc_2          constant uuid := '20000000-0000-4000-8000-000000000002';
  v_ms_proc_3          constant uuid := '20000000-0000-4000-8000-000000000003';
  v_ms_part_1          constant uuid := '20000000-0000-4000-8000-000000000004';
  v_ms_part_2          constant uuid := '20000000-0000-4000-8000-000000000005';
  v_ms_part_3          constant uuid := '20000000-0000-4000-8000-000000000006';
  v_ms_it_1            constant uuid := '20000000-0000-4000-8000-000000000007';
  v_ms_it_2            constant uuid := '20000000-0000-4000-8000-000000000008';
  v_ms_sub_1           constant uuid := '20000000-0000-4000-8000-000000000009';
  v_ms_sub_2           constant uuid := '20000000-0000-4000-8000-000000000010';
  v_ms_sub_3           constant uuid := '20000000-0000-4000-8000-000000000011';

  -- Routine Template & Runs
  v_tpl_proc_clean     constant uuid := '40000000-0000-4000-8000-000000000001';
  v_run_prev3          constant uuid := '41000000-0000-4000-8000-000000000001';
  v_run_prev2          constant uuid := '41000000-0000-4000-8000-000000000002';
  v_run_prev1          constant uuid := '41000000-0000-4000-8000-000000000003';
  v_run_curr           constant uuid := '41000000-0000-4000-8000-000000000004';

  -- Cycle Definition & Starter Published Snapshot
  v_cycle_q4           constant uuid := '42000000-0000-4000-8000-000000000001';
  v_snap_prev          constant uuid := '50000000-0000-4000-8000-000000000001';
  v_action_1           constant uuid := '60000000-0000-4000-8000-000000000001';
  v_action_2           constant uuid := '60000000-0000-4000-8000-000000000002';

  v_proc_steps         jsonb;
  v_part_stages        jsonb;
  v_snap_prev_steps    jsonb;
  v_history_12w_prev   jsonb;
  v_snap_entities      jsonb;
  v_snap_leadership    jsonb;
  v_snap_internal      jsonb;
BEGIN
  -- Resolve active admin owner if already bootstrapped
  SELECT id, full_name
  INTO v_owner_id, v_owner_name
  FROM public.profiles
  WHERE role = 'admin' AND is_active = true
  ORDER BY created_at ASC
  LIMIT 1;

  v_owner_name := COALESCE(v_owner_name, 'Project Owner');

  -- ---------------------------------------------------------------------------
  -- 1. Singleton workspace_settings (Locked Viewer Landing = 'latest_published')
  -- ---------------------------------------------------------------------------
  INSERT INTO public.workspace_settings (
    id, workspace_name, weekly_meeting_day, default_mask_aliases, viewer_default_landing, updated_by
  )
  VALUES (
    1, 'Cadence', 5, true, 'latest_published', v_owner_id
  )
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 2. Four Core Workstreams
  -- ---------------------------------------------------------------------------
  INSERT INTO public.workstreams (
    id, slug, name, description, status, health, current_phase, progress_percent,
    owner_id, enabled_modules, primary_link, sort_order
  )
  VALUES
    (
      v_ws_procurement,
      'procurement-dashboard',
      'Procurement Dashboard',
      'ติดตามข้อมูลจัดซื้อ SAP PO → SQL รายวัน พร้อมโครงสร้าง Dimension Star Schema และการคลีนชื่อ Vendor ภาษาไทยประจำสัปดาห์ก่อนรอบ Scheduled Refresh',
      'active', 'on_track', 'Star Schema & Vendor Dim', 72,
      v_owner_id,
      '{"milestones": true, "issues": true, "weekly_routine": true, "cycle_matrix": false}'::jsonb,
      NULL, 1
    ),
    (
      v_ws_partnership,
      'partnership-dashboard',
      'Partnership Dashboard',
      'ติดตามความคืบหน้าการตรวจเงื่อนไขและสถานะ Partner Rebate รายไตรมาส/รายปี ครอบคลุม 10+ Distributor ตั้งแต่รับไฟล์ถึงพร้อมเข้า Partner Meeting (ไม่เก็บตัวเลขทางการเงินในระบบนี้)',
      'active', 'at_risk', 'Q4 2026 Rebate Cycle', 60,
      v_owner_id,
      '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": true}'::jsonb,
      NULL, 2
    ),
    (
      v_ws_it_asset,
      'it-asset-data-dashboard',
      'IT Asset Data Dashboard',
      'ฐานข้อมูลประวัติการถือครองอุปกรณ์และซอฟต์แวร์ IT ย้อนหลังกว่า 10 ปี เน้นการบำรุงรักษาความถูกต้องของข้อมูลและรองรับการสืบค้น',
      'maintenance', 'on_track', 'Historical Archive & Maintenance', 95,
      v_owner_id,
      '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": false}'::jsonb,
      NULL, 3
    ),
    (
      v_ws_subcontract,
      'sub-contract-dashboard',
      'Sub-contract Dashboard',
      'Dashboard ติดตามงานจัดซื้อจัดจ้างผู้รับเหมาช่วง (Sub-contract) สำหรับโครงการก่อสร้าง อยู่ระหว่างพัฒนาโครงสร้างข้อมูลและหน้าจอหลัก',
      'active', 'blocked', 'Data Modeling & Initial Build', 35,
      v_owner_id,
      '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": false}'::jsonb,
      NULL, 4
    )
  ON CONFLICT DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 3. Milestones (11 across 4 workstreams)
  -- ---------------------------------------------------------------------------
  INSERT INTO public.milestones (
    id, workstream_id, title, description, target_date, progress_percent,
    manual_progress, status, sort_order, visibility
  )
  VALUES
    -- Procurement
    (v_ms_proc_1, v_ws_procurement, 'วางโครงสร้าง Fact PO และ Star Schema', '', v_curr_week_start - 21, 100, true,  'completed',   1, 'leadership_visible'),
    (v_ms_proc_2, v_ws_procurement, 'จัดทำ Vendor Dimension Table และมาตรฐานชื่อ Vendor ภาษาไทย', '', v_curr_week_start + 14, 0, false, 'in_progress', 2, 'leadership_visible'),
    (v_ms_proc_3, v_ws_procurement, 'ปรับปรุงหน้า Executive PO Overview และตั้งรอบ Scheduled Refresh', '', v_curr_week_start + 35, 0, false, 'planned',     3, 'leadership_visible'),
    -- Partnership
    (v_ms_part_1, v_ws_partnership, 'รวบรวมไฟล์ Excel และยืนยันเงื่อนไขรอบ Q4 2026', '', v_curr_week_start - 14, 100, true,  'completed',   1, 'leadership_visible'),
    (v_ms_part_2, v_ws_partnership, 'ตรวจทาน Reconciliation ครบทุก Distributor ในรอบ Q4', '', v_curr_week_start + 7,  0, false, 'in_progress', 2, 'leadership_visible'),
    (v_ms_part_3, v_ws_partnership, 'นำส่งสรุปให้ Manager และ Head of Procurement ก่อน Partner Meeting', '', v_curr_week_start + 21, 0, false, 'planned',     3, 'leadership_visible'),
    -- IT Asset
    (v_ms_it_1,   v_ws_it_asset,    'รวมฐานข้อมูลประวัติการถือครอง IT Asset ย้อนหลัง 10+ ปี', '', v_curr_week_start - 45, 100, true,  'completed',   1, 'leadership_visible'),
    (v_ms_it_2,   v_ws_it_asset,    'ดูแลความถูกต้องของข้อมูลโอนย้ายและอัปเดตรอบบำรุงรักษา', '', v_curr_week_start + 30, 90,  true,  'in_progress', 2, 'leadership_visible'),
    -- Sub-contract
    (v_ms_sub_1,  v_ws_subcontract, 'เก็บ Requirement และกำหนด KPI หลักร่วมกับทีมจัดซื้อก่อสร้าง', '', v_curr_week_start - 14, 100, true,  'completed',   1, 'leadership_visible'),
    (v_ms_sub_2,  v_ws_subcontract, 'เชื่อมต่อแหล่งข้อมูลและสร้าง Data Model หลัก', '', v_curr_week_start + 14, 0, false, 'in_progress', 2, 'leadership_visible'),
    (v_ms_sub_3,  v_ws_subcontract, 'ออกแบบหน้าจอ Dashboard และทำ UAT รอบแรก', '', v_curr_week_start + 35, 0, false, 'planned',     3, 'leadership_visible')
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 4. Tasks (18: done, in_progress, todo, blocked, backlog, team_internal)
  --    Seed Rule: Every item with carry_over_count >= 1 sets last_carried_week_key = v_prev_week_key.
  -- ---------------------------------------------------------------------------
  INSERT INTO public.tasks (
    id, workstream_id, milestone_id, title, description, status, owner_id,
    due_date, completed_at, carry_over_count, last_carried_week_key,
    captured_in_snapshot_id, visibility
  )
  VALUES
    -- Procurement (6)
    ('30000000-0000-4000-8000-000000000001', v_ws_procurement, v_ms_proc_2,
     'ออกแบบโครงสร้าง Vendor Dimension Table และ Key Mapping',
     'กำหนด Surrogate Key และโครงสร้างตาราง Dim Vendor รองรับการรวมชื่อซ้ำ',
     'done', v_owner_id, v_curr_week_start + 2, now() - interval '2 days', 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000002', v_ws_procurement, v_ms_proc_2,
     'แยกกลุ่มชื่อ Vendor ภาษาไทยที่สะกดต่างกัน (บจก./หจก.) รอบนำร่อง',
     'จัดกลุ่มคำนำหน้าและเว้นวรรคชื่อ Vendor ภาษาไทยชุดนำร่องเรียบร้อย',
     'done', v_owner_id, v_curr_week_start + 3, now() - interval '1 day', 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000003', v_ws_procurement, v_ms_proc_2,
     'ปรับหน้า PO Summary ตาม Category ให้รองรับ Drill-down รายเดือน',
     'ปรับโครงสร้าง Visual และตัวกรองตามกลุ่มงานจัดซื้อ',
     'in_progress', v_owner_id, v_curr_week_start + 4, NULL, 1, v_prev_week_key, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000004', v_ws_procurement, v_ms_proc_2,
     'ตรวจสอบความครบถ้วนของ Mapping Group สำหรับ Category ใหม่',
     '',
     'todo', v_owner_id, v_curr_week_start + 5, NULL, 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000005', v_ws_procurement, v_ms_proc_2,
     'รีแฟกเตอร์ SQL View เพื่อลดเวลารันก่อนรอบ Refresh ช่วงเช้า',
     'ปรับ Query Plan และ Index ภายในทีมเพื่อให้รอบ Scheduled Refresh เสถียรขึ้น',
     'in_progress', v_owner_id, v_curr_week_start + 4, NULL, 0, NULL, NULL, 'team_internal'),
    ('30000000-0000-4000-8000-000000000006', v_ws_procurement, v_ms_proc_3,
     'เพิ่มหน้าวิเคราะห์ Lead Time ของ PR-to-PO (เฟสถัดไป)',
     'รายการแผนงานอนาคตใน Backlog — ไม่นับเป็นงานค้างประจำสัปดาห์',
     'backlog', v_owner_id, NULL, NULL, 0, NULL, NULL, 'leadership_visible'),

    -- Partnership (5)
    ('30000000-0000-4000-8000-000000000007', v_ws_partnership, v_ms_part_2,
     'อัปเดตเทมเพลตเช็กเงื่อนไข Rebate รอบ Q4 2026',
     'ปรับโครงสร้าง Checklist เงื่อนไขรายคู่ค้าสำหรับรอบไตรมาส 4',
     'done', v_owner_id, v_curr_week_start + 1, now() - interval '3 days', 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000008', v_ws_partnership, v_ms_part_2,
     'ติดตามไฟล์สรุปเพิ่มเติมจากกลุ่ม Distributor ที่ยังส่งไม่ครบ',
     'ติดตามรอบส่งไฟล์จาก DIST-09 และ DIST-10',
     'in_progress', v_owner_id, v_curr_week_start + 4, NULL, 1, v_prev_week_key, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000009', v_ws_partnership, v_ms_part_2,
     'ตรวจสอบสาเหตุ Mismatch สำหรับ DIST-03 และ DIST-06',
     'รอตรวจสอบรายการ PO ปลายเดือนและยืนยันเกณฑ์โปรโมชันเสริม',
     'blocked', v_owner_id, v_curr_week_start + 3, NULL, 2, v_prev_week_key, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000010', v_ws_partnership, v_ms_part_3,
     'เตรียมสรุปประเด็นก่อนนัดทบทวนกับ Manager',
     'เช็กความพร้อมเอกสารประกอบการประชุมภายในทีม',
     'todo', v_owner_id, v_curr_week_start + 4, NULL, 0, NULL, NULL, 'team_internal'),
    ('30000000-0000-4000-8000-000000000011', v_ws_partnership, v_ms_part_3,
     'ออกแบบมุมมองเปรียบเทียบสถานะรายไตรมาส (Annual Summary)',
     'แผนงานเฟสถัดไปสำหรับสรุปภาพรวมทั้งปี',
     'backlog', v_owner_id, NULL, NULL, 0, NULL, NULL, 'leadership_visible'),

    -- IT Asset (3 — maintenance workstream)
    ('30000000-0000-4000-8000-000000000012', v_ws_it_asset, v_ms_it_2,
     'ตรวจสอบความครบถ้วนของรหัส Asset ที่โอนย้ายแผนกประจำเดือน',
     'ตรวจทานประวัติการโอนย้ายอุปกรณ์ประจำรอบเดือนเรียบร้อย',
     'done', v_owner_id, v_curr_week_start + 2, now() - interval '2 days', 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000013', v_ws_it_asset, v_ms_it_2,
     'อัปเดตเอกสาร Data Dictionary สำหรับคอลัมน์สถานะอุปกรณ์',
     'งานบำรุงรักษาที่เปิดในสัปดาห์นี้ (Workstream สถานะ Maintenance)',
     'todo', v_owner_id, v_curr_week_start + 5, NULL, 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000014', v_ws_it_asset, v_ms_it_2,
     'ปรับปรุงหน้าค้นหาประวัติ Software License รายบุคคล',
     'แผนงาน Backlog ระยะถัดไป',
     'backlog', v_owner_id, NULL, NULL, 0, NULL, NULL, 'leadership_visible'),

    -- Sub-contract (4)
    ('30000000-0000-4000-8000-000000000015', v_ws_subcontract, v_ms_sub_1,
     'สรุปรายการ KPI และโครงหน้า Overview ร่วมกับผู้ใช้งาน',
     'ยืนยันตัวชี้วัดหลักกับทีมจัดซื้อโครงการก่อสร้างเรียบร้อย',
     'done', v_owner_id, v_curr_week_start, now() - interval '4 days', 0, NULL, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000016', v_ws_subcontract, v_ms_sub_2,
     'จัดทำ Mapping โครงสร้างโครงการและหมวดงานผู้รับเหมาช่วง',
     'จัดกลุ่มหมวดงานหลักและรหัสโครงการก่อสร้าง',
     'in_progress', v_owner_id, v_curr_week_start + 4, NULL, 1, v_prev_week_key, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000017', v_ws_subcontract, v_ms_sub_2,
     'ดึงข้อมูลสัญญาและสถานะความคืบหน้าจากฐานข้อมูลกลาง',
     'รอสิทธิ์ Read-only View จากทีม IT',
     'blocked', v_owner_id, v_curr_week_start + 3, NULL, 1, v_prev_week_key, NULL, 'leadership_visible'),
    ('30000000-0000-4000-8000-000000000018', v_ws_subcontract, v_ms_sub_3,
     'เพิ่มมุมมองติดตาม SLA การอนุมัติใบสั่งจ้าง (เฟส 2)',
     'แผนงาน Backlog เฟส 2',
     'backlog', v_owner_id, NULL, NULL, 0, NULL, NULL, 'leadership_visible')
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 5. Issues & Blockers (4; IT Asset intentionally starts with 0 open issues)
  --    Seed Rule: Every item with carry_over_count >= 1 sets last_carried_week_key = v_prev_week_key.
  -- ---------------------------------------------------------------------------
  INSERT INTO public.issues (
    id, workstream_id, title, description, category, severity, waiting_on,
    status, owner_id, opened_at, resolved_at, resolution_note,
    carry_over_count, last_carried_week_key, captured_in_snapshot_id, visibility
  )
  VALUES
    ('31000000-0000-4000-8000-000000000001', v_ws_procurement,
     'พบชื่อ Vendor ใหม่จาก SAP มีรูปแบบเว้นวรรคและคำนำหน้าไม่ตรงมาตรฐาน',
     'อยู่ระหว่างเพิ่มกฎ Normalize คำนำหน้า บจก./หจก. ในตาราง Vendor Dim Mapping',
     'data_quality', 'medium', 'Internal', 'in_progress', v_owner_id,
     now() - interval '4 days', NULL, '', 0, NULL, NULL, 'leadership_visible'),
    ('31000000-0000-4000-8000-000000000002', v_ws_partnership,
     'DIST-03 มีรายการ PO ช่วงปลายเดือนไม่ตรงกับไฟล์ฝั่ง Distributor',
     'รอไฟล์ยืนยันรายการรอบตัดยอดปลายเดือนจากคู่ค้าเพื่อเทียบสถานะซ้ำ (ไม่ระบุตัวเลขทางการเงิน)',
     'data_quality', 'high', 'Distributor', 'open', v_owner_id,
     now() - interval '6 days', NULL, '', 1, v_prev_week_key, NULL, 'leadership_visible'),
    ('31000000-0000-4000-8000-000000000003', v_ws_partnership,
     'รอยืนยันเงื่อนไขโปรโมชันเสริมรอบ Q4 สำหรับ DIST-06',
     'รอทีมจัดซื้อยืนยันเกณฑ์การนับรายการโปรโมชันพิเศษของรอบไตรมาส 4',
     'dependency', 'high', 'Procurement User', 'open', v_owner_id,
     now() - interval '3 days', NULL, '', 0, NULL, NULL, 'leadership_visible'),
    ('31000000-0000-4000-8000-000000000004', v_ws_subcontract,
     'รอทีม IT เปิดสิทธิ์ Read-only เข้าถึง View ข้อมูลโครงการก่อสร้าง',
     'ส่งคำขอสิทธิ์เข้าถึงฐานข้อมูลกลางแล้ว รอการอนุมัติและเปิดสิทธิ์เพื่อเชื่อม Data Model',
     'dependency', 'critical', 'IT', 'open', v_owner_id,
     now() - interval '5 days', NULL, '', 1, v_prev_week_key, NULL, 'leadership_visible')
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 6. Procurement Weekly Routine Template (5 Thai Vendor-Cleaning Steps) & 4 Runs
  -- ---------------------------------------------------------------------------
  v_proc_steps := '[
    {"id": "proc_step_1", "order": 1, "title": "ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์", "is_required": true},
    {"id": "proc_step_2", "order": 2, "title": "ตรวจสอบและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน / คำนำหน้าซ้ำ (บจก./หจก.)", "is_required": true},
    {"id": "proc_step_3", "order": 3, "title": "อัปเดตตาราง Vendor Dimension Mapping บน SQL", "is_required": true},
    {"id": "proc_step_4", "order": 4, "title": "ตรวจสอบผล Scheduled Refresh บน Power BI", "is_required": true},
    {"id": "proc_step_5", "order": 5, "title": "สุ่มตรวจความครบถ้วนหน้า Dashboard ก่อนปิดรอบสัปดาห์", "is_required": true}
  ]'::jsonb;

  INSERT INTO public.routine_templates (id, workstream_id, name, steps, is_active)
  VALUES (
    v_tpl_proc_clean,
    v_ws_procurement,
    'คลีนชื่อ Vendor ภาษาไทยก่อน Scheduled Refresh',
    v_proc_steps,
    true
  )
  ON CONFLICT (id) DO NOTHING;

  v_snap_prev_steps := jsonb_build_array(
    jsonb_build_object('step_id', 'proc_step_1', 'order', 1, 'title', 'ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์', 'is_required', true, 'checked', true, 'checked_at', v_prev_published_at - interval '4 hours', 'checked_by', v_owner_id),
    jsonb_build_object('step_id', 'proc_step_2', 'order', 2, 'title', 'ตรวจสอบและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน / คำนำหน้าซ้ำ (บจก./หจก.)', 'is_required', true, 'checked', true, 'checked_at', v_prev_published_at - interval '3 hours', 'checked_by', v_owner_id),
    jsonb_build_object('step_id', 'proc_step_3', 'order', 3, 'title', 'อัปเดตตาราง Vendor Dimension Mapping บน SQL', 'is_required', true, 'checked', true, 'checked_at', v_prev_published_at - interval '2 hours', 'checked_by', v_owner_id),
    jsonb_build_object('step_id', 'proc_step_4', 'order', 4, 'title', 'ตรวจสอบผล Scheduled Refresh บน Power BI', 'is_required', true, 'checked', true, 'checked_at', v_prev_published_at - interval '1 hour',  'checked_by', v_owner_id),
    jsonb_build_object('step_id', 'proc_step_5', 'order', 5, 'title', 'สุ่มตรวจความครบถ้วนหน้า Dashboard ก่อนปิดรอบสัปดาห์', 'is_required', true, 'checked', true, 'checked_at', v_prev_published_at - interval '30 minutes', 'checked_by', v_owner_id)
  );

  INSERT INTO public.routine_runs (
    id, template_id, workstream_id, week_key, status, step_states, notes,
    performed_by, completed_at, visibility
  )
  VALUES
    (
      v_run_prev3, v_tpl_proc_clean, v_ws_procurement, v_prev3_week_key, 'completed',
      jsonb_build_array(
        jsonb_build_object('step_id', 'proc_step_1', 'order', 1, 'title', 'ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์', 'is_required', true, 'checked', true, 'checked_at', now() - interval '21 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_2', 'order', 2, 'title', 'ตรวจสอบและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน / คำนำหน้าซ้ำ (บจก./หจก.)', 'is_required', true, 'checked', true, 'checked_at', now() - interval '21 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_3', 'order', 3, 'title', 'อัปเดตตาราง Vendor Dimension Mapping บน SQL', 'is_required', true, 'checked', true, 'checked_at', now() - interval '21 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_4', 'order', 4, 'title', 'ตรวจสอบผล Scheduled Refresh บน Power BI', 'is_required', true, 'checked', true, 'checked_at', now() - interval '21 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_5', 'order', 5, 'title', 'สุ่มตรวจความครบถ้วนหน้า Dashboard ก่อนปิดรอบสัปดาห์', 'is_required', true, 'checked', true, 'checked_at', now() - interval '21 days', 'checked_by', v_owner_id)
      ),
      'คลีนชื่อ Vendor ใหม่ 2 รายการและรัน Refresh เรียบร้อยตรงเวลา',
      v_owner_id, now() - interval '21 days', 'leadership_visible'
    ),
    (
      v_run_prev2, v_tpl_proc_clean, v_ws_procurement, v_prev2_week_key, 'completed_with_issues',
      jsonb_build_array(
        jsonb_build_object('step_id', 'proc_step_1', 'order', 1, 'title', 'ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์', 'is_required', true, 'checked', true, 'checked_at', now() - interval '14 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_2', 'order', 2, 'title', 'ตรวจสอบและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน / คำนำหน้าซ้ำ (บจก./หจก.)', 'is_required', true, 'checked', true, 'checked_at', now() - interval '14 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_3', 'order', 3, 'title', 'อัปเดตตาราง Vendor Dimension Mapping บน SQL', 'is_required', true, 'checked', true, 'checked_at', now() - interval '14 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_4', 'order', 4, 'title', 'ตรวจสอบผล Scheduled Refresh บน Power BI', 'is_required', true, 'checked', true, 'checked_at', now() - interval '14 days', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_5', 'order', 5, 'title', 'สุ่มตรวจความครบถ้วนหน้า Dashboard ก่อนปิดรอบสัปดาห์', 'is_required', true, 'checked', true, 'checked_at', now() - interval '14 days', 'checked_by', v_owner_id)
      ),
      'พบ Vendor ภาษาไทยสะกดต่างกัน 3 รายการ และรอบ Refresh เช้าช้ากว่าปกติ — แก้ Mapping และตรวจสอบซ้ำแล้ว',
      v_owner_id, now() - interval '14 days', 'leadership_visible'
    ),
    (
      v_run_prev1, v_tpl_proc_clean, v_ws_procurement, v_prev_week_key, 'completed',
      v_snap_prev_steps,
      'อัปเดต Vendor Dim Mapping ครบถ้วน ไม่มีประเด็นติดขัด',
      v_owner_id, v_prev_published_at - interval '30 minutes', 'leadership_visible'
    ),
    (
      v_run_curr, v_tpl_proc_clean, v_ws_procurement, v_curr_week_key, 'pending',
      jsonb_build_array(
        jsonb_build_object('step_id', 'proc_step_1', 'order', 1, 'title', 'ดึงรายการ Vendor ใหม่จาก SAP PO ประจำสัปดาห์', 'is_required', true, 'checked', true,  'checked_at', now() - interval '1 day', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_2', 'order', 2, 'title', 'ตรวจสอบและรวมชื่อ Vendor ภาษาไทยที่สะกดต่างกัน / คำนำหน้าซ้ำ (บจก./หจก.)', 'is_required', true, 'checked', true,  'checked_at', now() - interval '12 hours', 'checked_by', v_owner_id),
        jsonb_build_object('step_id', 'proc_step_3', 'order', 3, 'title', 'อัปเดตตาราง Vendor Dimension Mapping บน SQL', 'is_required', true, 'checked', false, 'checked_at', NULL, 'checked_by', NULL),
        jsonb_build_object('step_id', 'proc_step_4', 'order', 4, 'title', 'ตรวจสอบผล Scheduled Refresh บน Power BI', 'is_required', true, 'checked', false, 'checked_at', NULL, 'checked_by', NULL),
        jsonb_build_object('step_id', 'proc_step_5', 'order', 5, 'title', 'สุ่มตรวจความครบถ้วนหน้า Dashboard ก่อนปิดรอบสัปดาห์', 'is_required', true, 'checked', false, 'checked_at', NULL, 'checked_by', NULL)
      ),
      'ดึงรายการ Vendor ใหม่และคัดแยกชื่อซ้ำแล้ว รออัปเดตลงตาราง SQL',
      v_owner_id, NULL, 'leadership_visible'
    )
  ON CONFLICT DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 7. Partnership Periodic Cycle ('Q4 2026', 7 Stages) & DIST-01..DIST-10
  --    ZERO real names, ZERO financial/baht fields.
  -- ---------------------------------------------------------------------------
  v_part_stages := '[
    {"id": "stage_1", "order": 1, "label": "รอไฟล์ Excel", "short_label": "รอไฟล์", "counts_as_ready_for_head": false, "is_terminal": false},
    {"id": "stage_2", "order": 2, "label": "ได้รับไฟล์", "short_label": "รับไฟล์แล้ว", "counts_as_ready_for_head": false, "is_terminal": false},
    {"id": "stage_3", "order": 3, "label": "กำลังคำนวณ/ตรวจเงื่อนไข", "short_label": "กำลังคำนวณ", "counts_as_ready_for_head": false, "is_terminal": false},
    {"id": "stage_4", "order": 4, "label": "ตรวจทานแล้ว", "short_label": "ตรวจทานแล้ว", "counts_as_ready_for_head": false, "is_terminal": false},
    {"id": "stage_5", "order": 5, "label": "ส่ง Manager", "short_label": "ส่ง Manager", "counts_as_ready_for_head": false, "is_terminal": false},
    {"id": "stage_6", "order": 6, "label": "ส่ง Head of Procurement", "short_label": "ส่ง Head", "counts_as_ready_for_head": true, "is_terminal": false},
    {"id": "stage_7", "order": 7, "label": "พร้อมเข้า Partner Meeting", "short_label": "พร้อมประชุม", "counts_as_ready_for_head": true, "is_terminal": true}
  ]'::jsonb;

  INSERT INTO public.cycle_definitions (id, workstream_id, name, stages, is_active, sort_order)
  VALUES (v_cycle_q4, v_ws_partnership, 'Q4 2026', v_part_stages, true, 1)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.cycle_entities (
    id, cycle_id, workstream_id, display_name, alias_code, current_stage_id,
    reconciliation_status, last_checked_at, checked_by, variance_note,
    owner_id, due_date, external_link, visibility, sort_order
  )
  VALUES
    ('43000000-0000-4000-8000-000000000001', v_cycle_q4, v_ws_partnership, 'Distributor 01 (ระบุชื่อภายหลัง)', 'DIST-01', 'stage_7', 'matched',     now() - interval '2 days', v_owner_id, 'ตรวจสอบเงื่อนไขและเทียบข้อมูลครบถ้วน ตรงกัน', v_owner_id, v_curr_week_start + 5, NULL, 'leadership_visible', 1),
    ('43000000-0000-4000-8000-000000000002', v_cycle_q4, v_ws_partnership, 'Distributor 02 (ระบุชื่อภายหลัง)', 'DIST-02', 'stage_6', 'matched',     now() - interval '2 days', v_owner_id, 'ผ่านการตรวจทานจาก Manager แล้ว ส่งต่อ Head', v_owner_id, v_curr_week_start + 5, NULL, 'leadership_visible', 2),
    ('43000000-0000-4000-8000-000000000003', v_cycle_q4, v_ws_partnership, 'Distributor 03 (ระบุชื่อภายหลัง)', 'DIST-03', 'stage_3', 'mismatch',    now() - interval '1 day',  v_owner_id, 'PO ปลายเดือนยังไม่เข้า SAP — รอเทียบกับไฟล์ยืนยันจาก Distributor', v_owner_id, v_curr_week_start + 4, NULL, 'leadership_visible', 3),
    ('43000000-0000-4000-8000-000000000004', v_cycle_q4, v_ws_partnership, 'Distributor 04 (ระบุชื่อภายหลัง)', 'DIST-04', 'stage_6', 'matched',     now() - interval '2 days', v_owner_id, 'ข้อมูลครบถ้วนและตรงกัน พร้อมนำส่ง Head', v_owner_id, v_curr_week_start + 5, NULL, 'leadership_visible', 4),
    ('43000000-0000-4000-8000-000000000005', v_cycle_q4, v_ws_partnership, 'Distributor 05 (ระบุชื่อภายหลัง)', 'DIST-05', 'stage_5', 'matched',     now() - interval '1 day',  v_owner_id, 'ตรวจทานเรียบร้อย อยู่ระหว่างรอ Manager พิจารณา', v_owner_id, v_curr_week_start + 6, NULL, 'leadership_visible', 5),
    ('43000000-0000-4000-8000-000000000006', v_cycle_q4, v_ws_partnership, 'Distributor 06 (ระบุชื่อภายหลัง)', 'DIST-06', 'stage_3', 'mismatch',    now() - interval '1 day',  v_owner_id, 'เงื่อนไขโปรโมชันเสริมไม่ตรงรอบบิล — รอทีมจัดซื้อยืนยันเกณฑ์', v_owner_id, v_curr_week_start + 4, NULL, 'leadership_visible', 6),
    ('43000000-0000-4000-8000-000000000007', v_cycle_q4, v_ws_partnership, 'Distributor 07 (ระบุชื่อภายหลัง)', 'DIST-07', 'stage_4', 'matched',     now() - interval '1 day',  v_owner_id, 'เทียบข้อมูลตรงกัน เตรียมจัดชุดส่ง Manager', v_owner_id, v_curr_week_start + 6, NULL, 'leadership_visible', 7),
    ('43000000-0000-4000-8000-000000000008', v_cycle_q4, v_ws_partnership, 'Distributor 08 (ระบุชื่อภายหลัง)', 'DIST-08', 'stage_2', 'not_checked', NULL,                      NULL,       'ได้รับไฟล์ Excel ต้นฉบับแล้ว อยู่ระหว่างจัดคิวตรวจ', v_owner_id, v_curr_week_start + 7, NULL, 'leadership_visible', 8),
    ('43000000-0000-4000-8000-000000000009', v_cycle_q4, v_ws_partnership, 'Distributor 09 (ระบุชื่อภายหลัง)', 'DIST-09', 'stage_1', 'not_checked', NULL,                      NULL,       'ส่งอีเมลติดตามไฟล์รอบที่ 2 แล้ว', v_owner_id, v_curr_week_start + 7, NULL, 'leadership_visible', 9),
    ('43000000-0000-4000-8000-000000000010', v_cycle_q4, v_ws_partnership, 'Distributor 10 (ระบุชื่อภายหลัง)', 'DIST-10', 'stage_1', 'not_checked', NULL,                      NULL,       'รอสรุปปิดยอดปลายไตรมาสจากฝั่งคู่ค้า', v_owner_id, v_curr_week_start + 7, NULL, 'leadership_visible', 10)
  ON CONFLICT DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 8. Starter Published Snapshot (prev_week) + Isolated snapshot_internal_notes
  --    Enables immediate testing of Viewer Option A (Latest Published default)
  --    and confirms viewer cannot read snapshot_internal_notes.
  -- ---------------------------------------------------------------------------
  IF NOT EXISTS (
    SELECT 1 FROM public.weekly_snapshots
    WHERE id = v_snap_prev OR week_key = v_prev_week_key
  ) THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'week_key', wk.wk_key,
      'status', CASE
        WHEN wk.wk_key = v_prev3_week_key THEN 'completed'
        WHEN wk.wk_key = v_prev2_week_key THEN 'completed_with_issues'
        WHEN wk.wk_key = v_prev_week_key  THEN 'completed'
        ELSE NULL
      END
    ) ORDER BY wk.wk_start ASC), '[]'::jsonb)
    INTO v_history_12w_prev
    FROM (
      SELECT (v_prev_week_start - (n * 7)) AS wk_start,
             to_char((v_prev_week_start - (n * 7)), 'IYYY-"W"IW') AS wk_key
      FROM generate_series(0, 11) AS n
    ) wk;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', ce.id,
      'display_name', ce.display_name,
      'alias_code', ce.alias_code,
      'current_stage_id', ce.current_stage_id,
      'current_stage_label', (SELECT s->>'label' FROM jsonb_array_elements(v_part_stages) s WHERE s->>'id' = ce.current_stage_id LIMIT 1),
      'reconciliation_status', ce.reconciliation_status,
      'last_checked_at', ce.last_checked_at,
      'checked_by', ce.checked_by,
      'checked_by_name', CASE WHEN ce.reconciliation_status = 'not_checked' THEN NULL ELSE v_owner_name END,
      'variance_note', ce.variance_note,
      'owner_id', ce.owner_id,
      'owner_name', v_owner_name,
      'due_date', ce.due_date,
      'external_link', ce.external_link,
      'sort_order', ce.sort_order
    ) ORDER BY ce.sort_order), '[]'::jsonb)
    INTO v_snap_entities
    FROM public.cycle_entities ce
    WHERE ce.cycle_id = v_cycle_q4 AND ce.visibility = 'leadership_visible';

    v_snap_leadership := jsonb_build_object(
      'schema_version', 1,
      'week_key', v_prev_week_key,
      'week_start', v_prev_week_start,
      'week_end', v_prev_week_end,
      'captured_at', v_prev_published_at,
      'cutoff_at', v_prev_cutoff_at,
      'summary_metrics', jsonb_build_object(
        'workstreams_total', 4,
        'on_track_count', 2,
        'at_risk_count', 1,
        'blocked_count', 1,
        'completed_tasks_count', 3,
        'active_tasks_count', 5,
        'carry_over_tasks_count', 1,
        'open_issues_count', 2,
        'resolved_issues_count', 0,
        'routine_anomaly_count', 0,
        'deliverables_count', 0
      ),
      'workstreams', jsonb_build_array(
        jsonb_build_object(
          'id', v_ws_procurement, 'slug', 'procurement-dashboard', 'name', 'Procurement Dashboard',
          'status', 'active', 'health', 'on_track', 'current_phase', 'Star Schema & Vendor Dim',
          'progress_percent', 65, 'owner_id', v_owner_id, 'owner_name', v_owner_name,
          'enabled_modules', '{"milestones": true, "issues": true, "weekly_routine": true, "cycle_matrix": false}'::jsonb,
          'primary_link', NULL, 'sort_order', 1,
          'milestones', jsonb_build_array(
            jsonb_build_object('id', v_ms_proc_1, 'title', 'วางโครงสร้าง Fact PO และ Star Schema', 'description', '', 'target_date', v_curr_week_start - 21, 'progress_percent', 100, 'manual_progress', true, 'status', 'completed', 'sort_order', 1),
            jsonb_build_object('id', v_ms_proc_2, 'title', 'จัดทำ Vendor Dimension Table และมาตรฐานชื่อ Vendor ภาษาไทย', 'description', '', 'target_date', v_curr_week_start + 14, 'progress_percent', 35, 'manual_progress', false, 'status', 'in_progress', 'sort_order', 2)
          ),
          'completed_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000101', 'milestone_id', v_ms_proc_1, 'title', 'ปิดโครงสร้างตาราง Fact PO และตรวจสอบ Relationship ครบถ้วน', 'description', '', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_prev_week_end, 'completed_at', v_prev_published_at - interval '1 day', 'carry_over_count', 0)
          ),
          'active_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000003', 'milestone_id', v_ms_proc_2, 'title', 'ปรับหน้า PO Summary ตาม Category ให้รองรับ Drill-down รายเดือน', 'description', '', 'status', 'in_progress', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_curr_week_start + 4, 'carry_over_count', 0)
          ),
          'open_issues', '[]'::jsonb,
          'resolved_issues', '[]'::jsonb,
          'routine_runs', jsonb_build_array(
            jsonb_build_object(
              'id', v_run_prev1, 'template_id', v_tpl_proc_clean, 'template_name', 'คลีนชื่อ Vendor ภาษาไทยก่อน Scheduled Refresh',
              'week_key', v_prev_week_key, 'status', 'completed', 'step_states', v_snap_prev_steps,
              'history_12w', v_history_12w_prev,
              'notes', 'อัปเดต Vendor Dim Mapping ครบถ้วน ไม่มีประเด็นติดขัด',
              'performed_by', v_owner_id, 'performed_by_name', v_owner_name, 'completed_at', v_prev_published_at - interval '30 minutes'
            )
          ),
          'cycles', '[]'::jsonb
        ),
        jsonb_build_object(
          'id', v_ws_partnership, 'slug', 'partnership-dashboard', 'name', 'Partnership Dashboard',
          'status', 'active', 'health', 'at_risk', 'current_phase', 'Q4 2026 Rebate Cycle',
          'progress_percent', 50, 'owner_id', v_owner_id, 'owner_name', v_owner_name,
          'enabled_modules', '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": true}'::jsonb,
          'primary_link', NULL, 'sort_order', 2,
          'milestones', jsonb_build_array(
            jsonb_build_object('id', v_ms_part_1, 'title', 'รวบรวมไฟล์ Excel และยืนยันเงื่อนไขรอบ Q4 2026', 'description', '', 'target_date', v_curr_week_start - 14, 'progress_percent', 100, 'manual_progress', true, 'status', 'completed', 'sort_order', 1),
            jsonb_build_object('id', v_ms_part_2, 'title', 'ตรวจทาน Reconciliation ครบทุก Distributor ในรอบ Q4', 'description', '', 'target_date', v_curr_week_start + 7, 'progress_percent', 50, 'manual_progress', false, 'status', 'in_progress', 'sort_order', 2)
          ),
          'completed_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000102', 'milestone_id', v_ms_part_1, 'title', 'เปิดรอบติดตาม Q4 2026 ครบทั้ง 10 Distributor พร้อมรหัส Alias', 'description', '', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_prev_week_end, 'completed_at', v_prev_published_at - interval '2 days', 'carry_over_count', 0)
          ),
          'active_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000008', 'milestone_id', v_ms_part_2, 'title', 'ติดตามไฟล์สรุปเพิ่มเติมจากกลุ่ม Distributor ที่ยังส่งไม่ครบ', 'description', '', 'status', 'in_progress', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_curr_week_start + 4, 'carry_over_count', 0),
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000009', 'milestone_id', v_ms_part_2, 'title', 'ตรวจสอบสาเหตุ Mismatch สำหรับ DIST-03 และ DIST-06', 'description', '', 'status', 'blocked', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_curr_week_start + 3, 'carry_over_count', 1)
          ),
          'open_issues', jsonb_build_array(
            jsonb_build_object('id', '31000000-0000-4000-8000-000000000002', 'title', 'DIST-03 มีรายการ PO ช่วงปลายเดือนไม่ตรงกับไฟล์ฝั่ง Distributor', 'description', '', 'category', 'data_quality', 'severity', 'high', 'waiting_on', 'Distributor', 'status', 'open', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'opened_at', v_prev_published_at - interval '2 days', 'age_days', 2, 'carry_over_count', 0)
          ),
          'resolved_issues', '[]'::jsonb,
          'routine_runs', '[]'::jsonb,
          'cycles', jsonb_build_array(
            jsonb_build_object(
              'cycle_id', v_cycle_q4,
              'name', 'Q4 2026',
              'stages', v_part_stages,
              'summary', jsonb_build_object(
                'total', 10, 'matched', 5, 'mismatch', 2, 'not_checked', 3,
                'ready_for_head', 3, 'ready_for_meeting', 1,
                'stage_counts', jsonb_build_array(
                  jsonb_build_object('stage_id', 'stage_1', 'label', 'รอไฟล์ Excel', 'count', 2),
                  jsonb_build_object('stage_id', 'stage_2', 'label', 'ได้รับไฟล์', 'count', 1),
                  jsonb_build_object('stage_id', 'stage_3', 'label', 'กำลังคำนวณ/ตรวจเงื่อนไข', 'count', 2),
                  jsonb_build_object('stage_id', 'stage_4', 'label', 'ตรวจทานแล้ว', 'count', 1),
                  jsonb_build_object('stage_id', 'stage_5', 'label', 'ส่ง Manager', 'count', 1),
                  jsonb_build_object('stage_id', 'stage_6', 'label', 'ส่ง Head of Procurement', 'count', 2),
                  jsonb_build_object('stage_id', 'stage_7', 'label', 'พร้อมเข้า Partner Meeting', 'count', 1)
                )
              ),
              'entities', v_snap_entities
            )
          )
        ),
        jsonb_build_object(
          'id', v_ws_it_asset, 'slug', 'it-asset-data-dashboard', 'name', 'IT Asset Data Dashboard',
          'status', 'maintenance', 'health', 'on_track', 'current_phase', 'Historical Archive & Maintenance',
          'progress_percent', 95, 'owner_id', v_owner_id, 'owner_name', v_owner_name,
          'enabled_modules', '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": false}'::jsonb,
          'primary_link', NULL, 'sort_order', 3,
          'milestones', jsonb_build_array(
            jsonb_build_object('id', v_ms_it_1, 'title', 'รวมฐานข้อมูลประวัติการถือครอง IT Asset ย้อนหลัง 10+ ปี', 'description', '', 'target_date', v_curr_week_start - 45, 'progress_percent', 100, 'manual_progress', true, 'status', 'completed', 'sort_order', 1),
            jsonb_build_object('id', v_ms_it_2, 'title', 'ดูแลความถูกต้องของข้อมูลโอนย้ายและอัปเดตรอบบำรุงรักษา', 'description', '', 'target_date', v_curr_week_start + 30, 'progress_percent', 90, 'manual_progress', true, 'status', 'in_progress', 'sort_order', 2)
          ),
          'completed_tasks', '[]'::jsonb,
          'active_tasks', '[]'::jsonb,
          'open_issues', '[]'::jsonb,
          'resolved_issues', '[]'::jsonb,
          'routine_runs', '[]'::jsonb,
          'cycles', '[]'::jsonb
        ),
        jsonb_build_object(
          'id', v_ws_subcontract, 'slug', 'sub-contract-dashboard', 'name', 'Sub-contract Dashboard',
          'status', 'active', 'health', 'blocked', 'current_phase', 'Data Modeling & Initial Build',
          'progress_percent', 30, 'owner_id', v_owner_id, 'owner_name', v_owner_name,
          'enabled_modules', '{"milestones": true, "issues": true, "weekly_routine": false, "cycle_matrix": false}'::jsonb,
          'primary_link', NULL, 'sort_order', 4,
          'milestones', jsonb_build_array(
            jsonb_build_object('id', v_ms_sub_1, 'title', 'เก็บ Requirement และกำหนด KPI หลักร่วมกับทีมจัดซื้อก่อสร้าง', 'description', '', 'target_date', v_curr_week_start - 14, 'progress_percent', 100, 'manual_progress', true, 'status', 'completed', 'sort_order', 1),
            jsonb_build_object('id', v_ms_sub_2, 'title', 'เชื่อมต่อแหล่งข้อมูลและสร้าง Data Model หลัก', 'description', '', 'target_date', v_curr_week_start + 14, 'progress_percent', 20, 'manual_progress', false, 'status', 'in_progress', 'sort_order', 2)
          ),
          'completed_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000103', 'milestone_id', v_ms_sub_1, 'title', 'ปิดเก็บ Requirement โครงสร้างข้อมูลจัดซื้อผู้รับเหมาช่วง', 'description', '', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_prev_week_end, 'completed_at', v_prev_published_at - interval '1 day', 'carry_over_count', 0)
          ),
          'active_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000016', 'milestone_id', v_ms_sub_2, 'title', 'จัดทำ Mapping โครงสร้างโครงการและหมวดงานผู้รับเหมาช่วง', 'description', '', 'status', 'in_progress', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_curr_week_start + 4, 'carry_over_count', 0),
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000017', 'milestone_id', v_ms_sub_2, 'title', 'ดึงข้อมูลสัญญาและสถานะความคืบหน้าจากฐานข้อมูลกลาง', 'description', '', 'status', 'blocked', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_curr_week_start + 3, 'carry_over_count', 0)
          ),
          'open_issues', jsonb_build_array(
            jsonb_build_object('id', '31000000-0000-4000-8000-000000000004', 'title', 'รอทีม IT เปิดสิทธิ์ Read-only เข้าถึง View ข้อมูลโครงการก่อสร้าง', 'description', '', 'category', 'dependency', 'severity', 'critical', 'waiting_on', 'IT', 'status', 'open', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'opened_at', v_prev_published_at - interval '1 day', 'age_days', 1, 'carry_over_count', 0)
          ),
          'resolved_issues', '[]'::jsonb,
          'routine_runs', '[]'::jsonb,
          'cycles', '[]'::jsonb
        )
      ),
      'deliverables', '[]'::jsonb
    );

    v_snap_internal := jsonb_build_object(
      'schema_version', 1,
      'week_key', v_prev_week_key,
      'week_start', v_prev_week_start,
      'week_end', v_prev_week_end,
      'captured_at', v_prev_published_at,
      'cutoff_at', v_prev_cutoff_at,
      'summary_metrics', jsonb_build_object(
        'workstreams_total', 1, 'on_track_count', 1, 'at_risk_count', 0, 'blocked_count', 0,
        'completed_tasks_count', 0, 'active_tasks_count', 1, 'carry_over_tasks_count', 0,
        'open_issues_count', 0, 'resolved_issues_count', 0, 'routine_anomaly_count', 0, 'deliverables_count', 0
      ),
      'workstreams', jsonb_build_array(
        jsonb_build_object(
          'id', v_ws_procurement, 'slug', 'procurement-dashboard', 'name', 'Procurement Dashboard',
          'status', 'active', 'health', 'on_track', 'current_phase', 'Star Schema & Vendor Dim',
          'progress_percent', 65, 'owner_id', v_owner_id, 'owner_name', v_owner_name,
          'enabled_modules', '{"milestones": true, "issues": true, "weekly_routine": true, "cycle_matrix": false}'::jsonb,
          'primary_link', NULL, 'sort_order', 1,
          'milestones', '[]'::jsonb,
          'completed_tasks', '[]'::jsonb,
          'active_tasks', jsonb_build_array(
            jsonb_build_object('id', '30000000-0000-4000-8000-000000000005', 'milestone_id', v_ms_proc_2, 'title', 'รีแฟกเตอร์ SQL View เพื่อลดเวลารันก่อนรอบ Refresh ช่วงเช้า', 'description', '', 'status', 'in_progress', 'owner_id', v_owner_id, 'owner_name', v_owner_name, 'due_date', v_curr_week_start + 4, 'carry_over_count', 0)
          ),
          'open_issues', '[]'::jsonb, 'resolved_issues', '[]'::jsonb, 'routine_runs', '[]'::jsonb, 'cycles', '[]'::jsonb
        )
      ),
      'deliverables', '[]'::jsonb
    );

    INSERT INTO public.weekly_snapshots (
      id, week_key, week_start, week_end, cutoff_at, status, headline,
      featured_deliverable_ids, leadership_payload, created_by, published_by, published_at
    )
    VALUES (
      v_snap_prev,
      v_prev_week_key,
      v_prev_week_start,
      v_prev_week_end,
      v_prev_cutoff_at,
      'published',
      'Procurement ขึ้นโครงสร้าง Fact PO ครบถ้วน; Partnership เริ่มรอบ Q4 ครบ 10 Distributor; Sub-contract ปิดเก็บ Requirement แล้ว',
      '{}',
      v_snap_leadership,
      v_owner_id,
      v_owner_id,
      v_prev_published_at
    );

    INSERT INTO public.snapshot_internal_notes (snapshot_id, notes, internal_payload, updated_by)
    VALUES (
      v_snap_prev,
      'หมายเหตุภายในตัวอย่าง: เตรียมไฟล์เทียบเงื่อนไข DIST-03 และติดตามสิทธิ์ SQL กับทีม IT ในสัปดาห์ถัดไป',
      v_snap_internal,
      v_owner_id
    )
    ON CONFLICT (snapshot_id) DO NOTHING;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 9. Two Starter Open Action Items (Surfacing in "ติดตามจากสัปดาห์ก่อน")
  -- ---------------------------------------------------------------------------
  INSERT INTO public.action_items (
    id, snapshot_id, workstream_id, source_comment_id, title, raised_by_label,
    owner_id, due_week, status, created_by, resolved_at
  )
  VALUES
    (
      v_action_1,
      (SELECT id FROM public.weekly_snapshots WHERE id = v_snap_prev OR week_key = v_prev_week_key ORDER BY created_at ASC LIMIT 1),
      v_ws_partnership,
      NULL,
      'ยืนยันรอบนำส่งสรุป Partnership Q4 สำหรับกลุ่ม Distributor ที่พร้อมแล้วให้ Head of Procurement',
      'Head of Procurement',
      v_owner_id,
      v_curr_week_key,
      'open',
      v_owner_id,
      NULL
    ),
    (
      v_action_2,
      (SELECT id FROM public.weekly_snapshots WHERE id = v_snap_prev OR week_key = v_prev_week_key ORDER BY created_at ASC LIMIT 1),
      v_ws_subcontract,
      NULL,
      'ติดตามคำขอเปิดสิทธิ์ Read-only ฐานข้อมูลโครงการก่อสร้างกับทีม IT ให้เสร็จภายในสัปดาห์นี้',
      'Manager',
      v_owner_id,
      v_curr_week_key,
      'open',
      v_owner_id,
      NULL
    )
  ON CONFLICT (id) DO NOTHING;

  -- Deliverables: Intentionally 0 starter rows (zero dead storage paths or fake URLs).
END $$;

COMMIT;
