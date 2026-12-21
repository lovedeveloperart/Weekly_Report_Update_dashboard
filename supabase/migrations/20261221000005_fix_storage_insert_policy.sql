-- ============================================================================
-- Cadence — Fix storage upload policy (found by live upload test)
-- In 0002, `storage.foldername(name)` sat inside a subquery over public.workstreams,
-- which also has a `name` column, so Postgres resolved it to w.name (the workstream
-- title) instead of the object path. The check was always false: nobody could
-- upload. Qualify the column as objects.name.
-- ============================================================================

DROP POLICY IF EXISTS storage_deliverables_insert_team ON storage.objects;

CREATE POLICY storage_deliverables_insert_team ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND objects.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$'
    AND EXISTS (
      SELECT 1 FROM public.workstreams w
      WHERE w.id::text = (storage.foldername(objects.name))[1]
        AND w.status <> 'archived'
    )
  );
