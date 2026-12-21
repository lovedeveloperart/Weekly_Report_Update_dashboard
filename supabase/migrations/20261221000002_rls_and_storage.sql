-- ============================================================================
-- Cadence — Migration 0002: 15-Table RLS Policies, Security Helpers & Private Storage
-- Companion Spec: docs/superpowers/specs/2026-12-21-db-rls-security-blueprint.md §4
-- Invariants:
--   * Default deny (RLS enabled) across all 15 public tables; anon has zero access
--   * viewer blocked from team_internal, draft snapshots, snapshot_internal_notes, and colleague emails
--   * Private bucket 'deliverables' (public = false, 5 MB max, WebP/PNG only — SVG forbidden)
--   * Zero direct Storage SELECT for viewer (all reads via RLS-checked server 15-min Signed URLs)
--   * Split Storage DELETE: admin = Emergency Purge (any), editor = uncaptured objects only
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Security Helper Functions
-- ----------------------------------------------------------------------------

-- Non-sensitive team roster RPC (omits email so viewers cannot enumerate colleague emails).
-- Live views accessible to viewer MUST resolve colleague display names via get_team_roster(),
-- never via direct PostgREST profiles(...) foreign-key joins.
CREATE OR REPLACE FUNCTION public.get_team_roster()
RETURNS TABLE (
  id          uuid,
  full_name   text,
  role        text,
  viewer_tier text,
  is_active   boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, p.full_name, p.role, p.viewer_tier, p.is_active
  FROM public.profiles p
  WHERE public.current_user_role() IS NOT NULL
  ORDER BY p.full_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_team_roster() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_team_roster() TO authenticated;

-- Polymorphic target visibility check for comments RLS
CREATE OR REPLACE FUNCTION public.can_viewer_access_target(p_target_type text, p_target_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE p_target_type
    WHEN 'snapshot'    THEN EXISTS (SELECT 1 FROM public.weekly_snapshots WHERE id = p_target_id AND status = 'published')
    WHEN 'workstream'  THEN EXISTS (SELECT 1 FROM public.workstreams WHERE id = p_target_id)
    WHEN 'task'        THEN EXISTS (SELECT 1 FROM public.tasks WHERE id = p_target_id AND visibility = 'leadership_visible')
    WHEN 'issue'       THEN EXISTS (SELECT 1 FROM public.issues WHERE id = p_target_id AND visibility = 'leadership_visible')
    WHEN 'deliverable' THEN EXISTS (SELECT 1 FROM public.deliverables WHERE id = p_target_id AND visibility = 'leadership_visible')
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.can_viewer_access_target(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_viewer_access_target(text, uuid) TO authenticated;

-- Storage deletion guard: true if object path is referenced by any captured deliverable or published snapshot.
-- Fail-closed (returns true) for non-team roles so viewers cannot probe team_internal storage paths as an existence oracle.
CREATE OR REPLACE FUNCTION public.is_deliverable_object_captured(p_object_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN COALESCE(public.current_user_role(), '') IN ('admin', 'editor') THEN (
      EXISTS (
        SELECT 1 FROM public.deliverables d
        WHERE d.captured_in_snapshot_id IS NOT NULL
          AND (d.image_path = p_object_path OR d.before_image_path = p_object_path)
      )
      OR EXISTS (
        SELECT 1 FROM public.weekly_snapshots ws
        WHERE ws.status = 'published'
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(ws.leadership_payload->'deliverables', '[]'::jsonb)) d
            WHERE d->>'image_path' = p_object_path OR d->>'before_image_path' = p_object_path
          )
      )
      OR EXISTS (
        SELECT 1 FROM public.weekly_snapshots ws
        JOIN public.snapshot_internal_notes sin ON sin.snapshot_id = ws.id
        WHERE ws.status = 'published'
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(sin.internal_payload->'deliverables', '[]'::jsonb)) d
            WHERE d->>'image_path' = p_object_path OR d->>'before_image_path' = p_object_path
          )
      )
    )
    ELSE true
  END;
$$;

REVOKE ALL ON FUNCTION public.is_deliverable_object_captured(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_deliverable_object_captured(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Enable Row-Level Security on All 15 Public Tables (Default Deny)
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_settings      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workstreams             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_snapshots        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snapshot_internal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliverables            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_templates       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_runs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cycle_definitions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cycle_entities          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_items            ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke anon table privileges as defense-in-depth alongside zero anon policies
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- ----------------------------------------------------------------------------
-- 3. Complete 15-Table RLS Policies
-- ----------------------------------------------------------------------------

-- Table 1: public.profiles
CREATE POLICY profiles_select_team ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) AND is_active = true);

CREATE POLICY profiles_insert_admin ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');

CREATE POLICY profiles_update_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin')
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND (SELECT public.current_user_role()) IS NOT NULL)
  WITH CHECK (id = (SELECT auth.uid()) AND (SELECT public.current_user_role()) IS NOT NULL);

CREATE POLICY profiles_delete_admin ON public.profiles
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin');

-- Table 2: public.workspace_settings (INSERT & DELETE denied for all client roles)
CREATE POLICY workspace_settings_select_all ON public.workspace_settings
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IS NOT NULL);

CREATE POLICY workspace_settings_update_admin ON public.workspace_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin')
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');

-- Table 3: public.workstreams (editor cannot archive, unarchive, or delete)
CREATE POLICY workstreams_select_all ON public.workstreams
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IS NOT NULL);

CREATE POLICY workstreams_write_admin ON public.workstreams
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin')
  WITH CHECK ((SELECT public.current_user_role()) = 'admin');

CREATE POLICY workstreams_insert_editor ON public.workstreams
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) = 'editor' AND status <> 'archived');

CREATE POLICY workstreams_update_editor ON public.workstreams
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) = 'editor' AND status <> 'archived')
  WITH CHECK ((SELECT public.current_user_role()) = 'editor' AND status <> 'archived');

-- Table 4: public.milestones
CREATE POLICY milestones_select_policy ON public.milestones
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY milestones_write_team ON public.milestones
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- Table 5: public.tasks
CREATE POLICY tasks_select_policy ON public.tasks
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY tasks_write_team ON public.tasks
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- Table 6: public.issues
CREATE POLICY issues_select_policy ON public.issues
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY issues_write_team ON public.issues
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- Table 7: public.deliverables (editor can delete only uncaptured rows; admin has Emergency Purge)
CREATE POLICY deliverables_select_policy ON public.deliverables
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY deliverables_insert_team ON public.deliverables
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND created_by = (SELECT auth.uid())
  );

CREATE POLICY deliverables_update_team ON public.deliverables
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY deliverables_delete_admin ON public.deliverables
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin');

CREATE POLICY deliverables_delete_editor ON public.deliverables
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'editor'
    AND captured_in_snapshot_id IS NULL
  );

-- Table 8: public.routine_templates (editors deactivate via is_active = false; only admin can DELETE)
CREATE POLICY routine_templates_select_all ON public.routine_templates
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IS NOT NULL);

CREATE POLICY routine_templates_insert_team ON public.routine_templates
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY routine_templates_update_team ON public.routine_templates
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY routine_templates_delete_admin ON public.routine_templates
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin');

-- Table 9: public.routine_runs
CREATE POLICY routine_runs_select_policy ON public.routine_runs
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY routine_runs_write_team ON public.routine_runs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- Table 10: public.cycle_definitions (only admin can DELETE)
CREATE POLICY cycle_definitions_select_all ON public.cycle_definitions
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IS NOT NULL);

CREATE POLICY cycle_definitions_insert_team ON public.cycle_definitions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY cycle_definitions_update_team ON public.cycle_definitions
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY cycle_definitions_delete_admin ON public.cycle_definitions
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin');

-- Table 11: public.cycle_entities
CREATE POLICY cycle_entities_select_policy ON public.cycle_entities
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND visibility = 'leadership_visible')
  );

CREATE POLICY cycle_entities_write_team ON public.cycle_entities
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- Table 12: public.weekly_snapshots (viewer sees published ONLY)
CREATE POLICY snapshots_select_policy ON public.weekly_snapshots
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR ((SELECT public.current_user_role()) = 'viewer' AND status = 'published')
  );

CREATE POLICY snapshots_insert_team ON public.weekly_snapshots
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND status = 'draft'
  );

CREATE POLICY snapshots_update_team ON public.weekly_snapshots
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY snapshots_delete_draft_team ON public.weekly_snapshots
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND status = 'draft'
  );

-- Table 13: public.snapshot_internal_notes (ZERO viewer policies = default deny; INSERT & DELETE restricted to parent draft)
CREATE POLICY snapshot_internal_notes_select_team ON public.snapshot_internal_notes
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY snapshot_internal_notes_insert_draft_team ON public.snapshot_internal_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND EXISTS (
      SELECT 1 FROM public.weekly_snapshots ws
      WHERE ws.id = snapshot_id AND ws.status = 'draft'
    )
  );

CREATE POLICY snapshot_internal_notes_update_team ON public.snapshot_internal_notes
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY snapshot_internal_notes_delete_draft_team ON public.snapshot_internal_notes
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND EXISTS (
      SELECT 1 FROM public.weekly_snapshots ws
      WHERE ws.id = snapshot_id AND ws.status = 'draft'
    )
  );

-- Table 14: public.comments (polymorphic target access verified for viewer)
CREATE POLICY comments_select_policy ON public.comments
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR (
      (SELECT public.current_user_role()) = 'viewer'
      AND visibility = 'leadership_visible'
      AND public.can_viewer_access_target(target_type, target_id)
    )
  );

CREATE POLICY comments_insert_team ON public.comments
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND author_id = (SELECT auth.uid())
  );

CREATE POLICY comments_insert_viewer ON public.comments
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
    AND public.can_viewer_access_target(target_type, target_id)
  );

CREATE POLICY comments_update_team ON public.comments
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY comments_update_viewer ON public.comments
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
    AND public.can_viewer_access_target(target_type, target_id)
  )
  WITH CHECK (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
    AND public.can_viewer_access_target(target_type, target_id)
  );

CREATE POLICY comments_delete_admin ON public.comments
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin');

CREATE POLICY comments_delete_editor ON public.comments
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'editor'
    AND author_id = (SELECT auth.uid())
  );

CREATE POLICY comments_delete_viewer ON public.comments
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'viewer'
    AND author_id = (SELECT auth.uid())
    AND visibility = 'leadership_visible'
  );

-- Table 15: public.action_items (viewer reads non-draft-attached items & raises open items on published snapshots)
CREATE POLICY action_items_select_policy ON public.action_items
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    OR (
      (SELECT public.current_user_role()) = 'viewer'
      AND (
        snapshot_id IS NULL
        OR EXISTS (SELECT 1 FROM public.weekly_snapshots ws WHERE ws.id = snapshot_id AND ws.status = 'published')
      )
    )
  );

CREATE POLICY action_items_insert_team ON public.action_items
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND created_by = (SELECT auth.uid())
  );

CREATE POLICY action_items_insert_viewer ON public.action_items
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = 'viewer'
    AND created_by = (SELECT auth.uid())
    AND status = 'open'
    AND (
      snapshot_id IS NULL
      OR EXISTS (SELECT 1 FROM public.weekly_snapshots ws WHERE ws.id = snapshot_id AND ws.status = 'published')
    )
    AND (
      source_comment_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.comments c
        WHERE c.id = source_comment_id
          AND c.author_id = (SELECT auth.uid())
          AND c.visibility = 'leadership_visible'
      )
    )
  );

CREATE POLICY action_items_update_team ON public.action_items
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('admin', 'editor'));

CREATE POLICY action_items_delete_team ON public.action_items
  FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) IN ('admin', 'editor'));

-- ----------------------------------------------------------------------------
-- 4. Private Storage Bucket ('deliverables') & storage.objects RLS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'deliverables',
  'deliverables',
  false,
  5242880,                           -- 5 MB max (redacted WebP averages ~150-300 KB)
  ARRAY['image/webp', 'image/png']   -- SVG explicitly forbidden (XSS risk)
)
ON CONFLICT (id) DO UPDATE
SET public             = false,
    file_size_limit    = 5242880,
    allowed_mime_types = ARRAY['image/webp', 'image/png'];

-- INSERT: admin & editor only, valid 2-segment UUID path matching an existing non-archived workstream
CREATE POLICY storage_deliverables_insert_team ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$'
    AND EXISTS (
      SELECT 1 FROM public.workstreams w
      WHERE w.id::text = (storage.foldername(name))[1]
        AND w.status <> 'archived'
    )
  );

-- SELECT: admin & editor ONLY (ZERO direct Storage SELECT for viewer — forces RLS-verified 15-min Signed URLs)
CREATE POLICY storage_deliverables_select_team ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) IN ('admin', 'editor')
  );

-- UPDATE: zero policies (objects are immutable once uploaded)

-- DELETE: split by role — admin can Emergency-Purge any object; editor can delete uncaptured objects only
CREATE POLICY storage_deliverables_delete_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) = 'admin'
  );

CREATE POLICY storage_deliverables_delete_editor ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) = 'editor'
    AND NOT public.is_deliverable_object_captured(name)
  );
