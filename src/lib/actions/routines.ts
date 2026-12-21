'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { routineStepToggleSchema, routineTemplateSchema, updateRoutineRunSchema } from '@/lib/validation/schemas';
import type { RoutineStepState } from '@/types/database';
import { dbError, invalid, notAllowed, ok, type ActionResult } from './result';
import { actionSession, SIGNED_OUT } from './session';

/** Admin/editor only: idempotently creates this week's run from a frozen copy of the template steps. */
export async function ensureRoutineRunAction(input: { template_id: string; week_key?: string }): Promise<ActionResult<{ id: string }>> {
  const parsed = z
    .object({ template_id: z.guid(), week_key: z.string().regex(/^\d{4}-W\d{2}$/).optional() })
    .safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { data, error } = await s.supabase.rpc('ensure_weekly_routine_run', {
    p_template_id: parsed.data.template_id,
    p_week_key: parsed.data.week_key,
  });
  if (error) return dbError(error);
  revalidatePath('/', 'layout');
  return ok({ id: data as string });
}

/**
 * Update a run's status/notes, or tick one checklist step (`step`). Notes are required for
 * `completed_with_issues` / `skipped`; `completed` requires every required step to be ticked.
 */
export async function updateRoutineRunAction(input: {
  id: string;
  status?: z.input<typeof updateRoutineRunSchema>['status'];
  notes?: string | null;
  step?: { step_id: string; checked: boolean };
}): Promise<ActionResult> {
  const s = await actionSession();
  if (!s) return SIGNED_OUT;

  const { data: run, error: loadError } = await s.supabase.from('routine_runs').select('id, step_states, status, notes').eq('id', input.id).maybeSingle();
  if (loadError) return dbError(loadError);
  if (!run) return notAllowed;
  let steps = run.step_states as unknown as RoutineStepState[];
  const patch: { step_states?: RoutineStepState[]; status?: string; notes?: string } = {};

  if (input.step) {
    const parsedStep = routineStepToggleSchema.safeParse({ id: input.id, ...input.step });
    if (!parsedStep.success) return invalid(parsedStep.error);
    if (!steps.some((st) => st.step_id === input.step!.step_id)) return notAllowed;
    steps = steps.map((st) =>
      st.step_id === input.step!.step_id
        ? { ...st, checked: input.step!.checked, checked_at: input.step!.checked ? new Date().toISOString() : null, checked_by: input.step!.checked ? s.userId : null }
        : st,
    );
    patch.step_states = steps;
  }

  if (input.status !== undefined || input.notes !== undefined) {
    const parsed = updateRoutineRunSchema.safeParse({ id: input.id, status: input.status ?? run.status, notes: input.notes ?? run.notes });
    if (!parsed.success) return invalid(parsed.error);
    if (parsed.data.status === 'completed' && steps.some((st) => st.is_required && !st.checked)) {
      return { ok: false, error: 'ยังมีขั้นตอนที่จำเป็นยังไม่ได้ติ๊ก หากมีประเด็นให้เลือก "เสร็จ (มีประเด็น)" พร้อมหมายเหตุ' };
    }
    patch.status = parsed.data.status;
    patch.notes = parsed.data.notes ?? '';
  }

  const { data, error } = await s.supabase
    .from('routine_runs')
    .update({ ...patch, step_states: patch.step_states as unknown as never })
    .eq('id', input.id)
    .select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  revalidatePath('/', 'layout');
  return ok(null);
}

/** Template edits never touch existing runs: each run keeps its own copy of the steps. */
export async function updateRoutineTemplateAction(input: z.input<typeof routineTemplateSchema>): Promise<ActionResult> {
  const parsed = routineTemplateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await actionSession();
  if (!s) return SIGNED_OUT;
  const { id, ...patch } = parsed.data;
  const { data, error } = await s.supabase.from('routine_templates').update(patch).eq('id', id).select('id');
  if (error) return dbError(error);
  if (!data?.length) return notAllowed;
  revalidatePath('/', 'layout');
  return ok(null);
}
