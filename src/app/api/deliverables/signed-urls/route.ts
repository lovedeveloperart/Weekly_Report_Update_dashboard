import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authoriseAndSign } from '@/lib/supabase/signed-urls';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { uuid } from '@/lib/validation/schemas';

const body = z.object({
  source: z.enum(['deliverable', 'snapshot']),
  id: uuid,
  paths: z.array(z.string().min(1).max(200)).min(1).max(100),
  meetingMode: z.boolean().optional(),
});

const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return reply({ error: 'unauthorized' }, 401);

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'invalid request' }, 400);

  const items = await authoriseAndSign(parsed.data);
  return items ? reply({ items }) : reply({ error: 'not found' }, 404);
}
