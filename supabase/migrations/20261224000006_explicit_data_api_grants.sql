-- New Supabase projects no longer grant table access to the API roles automatically.
-- Without these grants every query fails with 42501 before RLS is even consulted.
--
-- A grant only opens the door; the RLS policies still decide which rows each user gets.
-- `anon` gets nothing on purpose: the app never reads data before sign-in.
-- Any later migration that creates a table must add its own grants.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Signed-in users (filtered by RLS).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- Server-only admin key: invites, user management, signing image URLs.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
