import { z } from 'zod';
import { requireCaller } from '@/lib/auth/guards';
import { jsonNoStore, readJson } from '@/lib/http';
import { DeliverableAccessError, signAuthorizedDeliverablePaths } from '@/lib/supabase/signed-urls';

const bodySchema = z.object({
  source: z.enum(['deliverable', 'snapshot']),
  id: z.guid(),
  paths: z.array(z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|png)$/)).max(50),
  meetingMode: z.boolean().optional(),
});

/**
 * POST { source, id, paths, meetingMode? } -> { items } with 900s signed URLs (T-10; RF-5 refresh).
 * Unknown targets and paths the caller may not see both answer 404, so existence is not revealed.
 */
export async function POST(req: Request): Promise<Response> {
  const caller = await requireCaller();
  if (caller instanceof Response) return caller;

  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonNoStore({ error: 'invalid_request' }, 400);

  try {
    return jsonNoStore({ items: await signAuthorizedDeliverablePaths(parsed.data) });
  } catch (err) {
    if (err instanceof DeliverableAccessError) {
      return err.status === 401 ? jsonNoStore({ error: 'unauthorized' }, 401) : jsonNoStore({ error: 'not_found' }, 404);
    }
    return jsonNoStore({ error: 'server_error' }, 500);
  }
}
