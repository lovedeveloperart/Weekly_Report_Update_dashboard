-- The original storage_deliverables_insert_team policy used an unqualified `name` inside
-- EXISTS (... FROM public.workstreams w), which Postgres bound to w.name instead of the object
-- path. The folder check never matched, so every upload was rejected.
DROP POLICY IF EXISTS storage_deliverables_insert_team ON storage.objects;

CREATE POLICY storage_deliverables_insert_team ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'deliverables'
    AND (SELECT public.current_user_role()) IN ('admin', 'editor')
    AND objects.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$'
    AND EXISTS (
      SELECT 1
      FROM public.workstreams w
      WHERE w.id::text = (storage.foldername(objects.name))[1]
        AND w.status <> 'archived'
    )
  );
