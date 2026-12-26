-- Saves a comment and, when it is flagged, its action item in one transaction:
-- if either insert fails, neither row is kept.
-- SECURITY INVOKER: every insert is still checked by the caller's own RLS policies.
CREATE FUNCTION public.create_comment_with_followup(
  p_target_type   text,
  p_target_id     uuid,
  p_body          text,
  p_visibility    text,
  p_is_followup   boolean,
  p_workstream_id uuid DEFAULT NULL,
  p_snapshot_id   uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role    text := public.current_user_role();
  v_profile public.profiles%ROWTYPE;
  v_id      uuid := gen_random_uuid();
BEGIN
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Forbidden: active user account required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.comments (id, target_type, target_id, author_id, body, visibility, is_followup_flag)
  VALUES (v_id, p_target_type, p_target_id, auth.uid(), p_body,
          CASE WHEN v_role = 'viewer' THEN 'leadership_visible' ELSE p_visibility END,
          p_is_followup);

  IF p_is_followup THEN
    INSERT INTO public.action_items (title, raised_by_label, created_by, source_comment_id, workstream_id, snapshot_id, status)
    VALUES (left(p_body, 200),
            CASE v_profile.viewer_tier
              WHEN 'head_of_procurement' THEN 'Head of Procurement'
              WHEN 'manager' THEN 'Manager'
              ELSE v_profile.full_name
            END,
            auth.uid(), v_id, p_workstream_id, p_snapshot_id, 'open');
  END IF;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_comment_with_followup(text, uuid, text, text, boolean, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_comment_with_followup(text, uuid, text, text, boolean, uuid, uuid) TO authenticated;
