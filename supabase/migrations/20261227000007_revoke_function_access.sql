-- Supabase grants EXECUTE on new functions directly to `anon` and `authenticated`, so the earlier
-- "REVOKE ... FROM PUBLIC" lines did not remove it. Every function also checks the caller's role,
-- so this is a second lock, not the only one.

-- People who are not signed in can call nothing.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;

-- Internal helper: only the task trigger (which runs as the owner) needs it.
REVOKE EXECUTE ON FUNCTION public.recompute_milestone_progress(uuid) FROM authenticated;

-- Row triggers and RLS still need these for signed-in users and the server key.
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;

-- The same default for functions added by later migrations.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon;
