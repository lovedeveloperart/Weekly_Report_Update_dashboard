'use server';

import { z } from 'zod';
import { httpUrl, uuid, weekKey } from '@/lib/validation/schemas';
import { runAction, UserError, written } from './run';

const path = z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|png)$/).nullable();
const deliverableSchema = z
  .object({
    workstream_id: uuid,
    title: z.string().trim().min(1, 'กรุณาระบุชื่อชิ้นงาน').max(200),
    caption: z.string().trim().max(1000).default(''),
    deliverable_type: z.enum(['screenshot', 'before_after', 'link']),
    image_path: path.default(null),
    before_image_path: path.default(null),
    external_url: httpUrl.default(null),
    week_key: weekKey,
    visibility: z.enum(['team_internal', 'leadership_visible']).default('leadership_visible'),
  })
  .refine((d) => (d.deliverable_type === 'link' ? d.external_url : d.image_path), { message: 'ยังไม่มีภาพหรือลิงก์' })
  .refine((d) => d.deliverable_type !== 'before_after' || d.before_image_path, { message: 'ต้องมีภาพ Before และ After' })
  .refine((d) => [d.image_path, d.before_image_path].every((p) => !p || p.startsWith(`${d.workstream_id}/`)), {
    message: 'ตำแหน่งไฟล์ไม่ตรงกับ Workstream',
  });

export async function createDeliverableAction(input: z.input<typeof deliverableSchema>) {
  return runAction(async (supabase, userId) => {
    const values = deliverableSchema.parse(input);
    written(await supabase.from('deliverables').insert({ ...values, created_by: userId }).select('id'));
    return null;
  });
}

export async function setDeliverableFeaturedAction(id: string, featured: boolean) {
  return runAction(async (supabase) => {
    written(await supabase.from('deliverables').update({ is_featured: featured }).eq('id', uuid.parse(id)).select('id'));
    return null;
  });
}

export async function deleteDeliverableAction(id: string) {
  return runAction(async (supabase) => {
    const { data: row } = await supabase.from('deliverables').select('image_path, before_image_path').eq('id', uuid.parse(id)).maybeSingle();
    if (!row) throw new UserError('ไม่พบชิ้นงาน');
    written(await supabase.from('deliverables').delete().eq('id', id).select('id'));
    const paths = [row.image_path, row.before_image_path].filter((p): p is string => Boolean(p));
    // Storage RLS keeps captured objects for editors, so published weeks can still replay them.
    if (paths.length) await supabase.storage.from('deliverables').remove(paths);
    return null;
  });
}
