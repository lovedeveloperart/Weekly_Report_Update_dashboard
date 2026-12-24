'use server';

import { z } from 'zod';
import { updateCycleEntitySchema, uuid } from '@/lib/validation/schemas';
import { runAction, written } from './run';

export async function updateCycleEntityAction(input: z.input<typeof updateCycleEntitySchema>) {
  return runAction(async (supabase, userId) => {
    const { id, ...values } = updateCycleEntitySchema.parse(input);
    const checked = values.reconciliation_status
      ? { last_checked_at: new Date().toISOString(), checked_by: userId }
      : {};
    written(await supabase.from('cycle_entities').update({ ...values, ...checked }).eq('id', id).select('id'));
    return null;
  });
}

export async function cloneCycleAction(sourceCycleId: string, newName: string) {
  return runAction(async (supabase) => {
    const { error } = await supabase.rpc('clone_cycle', {
      p_source_cycle_id: uuid.parse(sourceCycleId),
      p_new_name: z.string().trim().min(1, 'กรุณาระบุชื่อรอบ').max(60).parse(newName),
    });
    if (error) throw error;
    return null;
  });
}
