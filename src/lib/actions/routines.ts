'use server';

import { z } from 'zod';
import type { Json } from '@/types/database.gen';
import { updateRoutineRunSchema, uuid, weekKey } from '@/lib/validation/schemas';
import { runAction, written } from './run';

export async function ensureRoutineRunAction(templateId: string, week: string) {
  return runAction(async (supabase) => {
    const { data, error } = await supabase.rpc('ensure_weekly_routine_run', {
      p_template_id: uuid.parse(templateId),
      p_week_key: weekKey.parse(week),
    });
    if (error) throw error;
    return data as string;
  });
}

export async function updateRoutineRunAction(input: z.input<typeof updateRoutineRunSchema>) {
  return runAction(async (supabase, userId) => {
    const { id, ...values } = updateRoutineRunSchema.parse(input);
    written(await supabase.from('routine_runs').update({ ...values, performed_by: userId }).eq('id', id).select('id'));
    return null;
  });
}

const templateSchema = z.object({
  id: uuid,
  name: z.string().trim().min(1).max(120),
  steps: z
    .array(z.object({ id: z.string().min(1), order: z.number().int(), title: z.string().trim().min(1, 'ทุกขั้นต้องมีชื่อ').max(300), is_required: z.boolean() }))
    .min(1)
    .max(30),
  /** When set, this still-pending run takes the new steps, keeping ticks on unchanged ids. */
  syncRunId: uuid.optional(),
});

export async function updateRoutineTemplateAction(input: z.input<typeof templateSchema>) {
  return runAction(async (supabase) => {
    const { id, name, steps, syncRunId } = templateSchema.parse(input);
    written(await supabase.from('routine_templates').update({ name, steps }).eq('id', id).select('id'));
    if (syncRunId) {
      const { data: run } = await supabase.from('routine_runs').select('step_states, status').eq('id', syncRunId).maybeSingle();
      if (run?.status === 'pending') {
        const previous = new Map((run.step_states as Array<{ step_id: string }>).map((s) => [s.step_id, s]));
        const merged = steps.map((s) => ({
          checked: false,
          checked_at: null,
          checked_by: null,
          ...previous.get(s.id),
          step_id: s.id,
          order: s.order,
          title: s.title,
          is_required: s.is_required,
        }));
        written(await supabase.from('routine_runs').update({ step_states: merged as unknown as NonNullable<Json> }).eq('id', syncRunId).select('id'));
      }
    }
    return null;
  });
}
