-- ============================================================================
-- Cadence — live_weekly_preview(): Live Weekly Review data
-- Uses the same internal builder as prepare/publish, so the Live view shows exactly
-- what would be frozen if the current week were published now (delta capture,
-- backlog/archived exclusion, carry-over counts, routine history, cycle summary).
--   viewer        -> { leadership, internal: null }
--   admin/editor  -> { leadership, internal }
-- Read-only: no rows are written.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.live_weekly_preview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role       text := COALESCE(public.current_user_role(), '');
  v_week_start date := date_trunc('week', (now() AT TIME ZONE 'Asia/Bangkok')::timestamp)::date;
  v_week_end   date := v_week_start + 6;
  v_week_key   text := to_char(v_week_start, 'IYYY-"W"IW');
BEGIN
  IF v_role NOT IN ('admin', 'editor', 'viewer') THEN
    RAISE EXCEPTION 'Forbidden: active account required' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'leadership', public._build_visibility_payload('leadership_visible', v_week_key, v_week_start, v_week_end, now()),
    'internal', CASE
      WHEN v_role IN ('admin', 'editor')
        THEN public._build_visibility_payload('team_internal', v_week_key, v_week_start, v_week_end, now())
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.live_weekly_preview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.live_weekly_preview() TO authenticated;
