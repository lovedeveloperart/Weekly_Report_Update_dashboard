'use server';

import { z } from 'zod';
import { runAction, written } from './run';

const workspaceSchema = z.object({
  workspace_name: z.string().trim().min(1, 'กรุณาระบุชื่อ').max(80),
  weekly_meeting_day: z.number().int().min(0).max(6),
  default_mask_aliases: z.boolean(),
});

export async function updateWorkspaceSettingsAction(input: z.input<typeof workspaceSchema>) {
  return runAction(async (supabase, userId) => {
    const values = workspaceSchema.parse(input);
    written(await supabase.from('workspace_settings').update({ ...values, updated_by: userId }).eq('id', 1).select('id'));
    return null;
  });
}

const profileSchema = z.object({
  full_name: z.string().trim().min(1, 'กรุณาระบุชื่อ').max(120),
  default_view: z.enum(['executive', 'operational']),
});

export async function updateOwnProfileAction(input: z.input<typeof profileSchema>) {
  return runAction(async (supabase, userId) => {
    written(await supabase.from('profiles').update(profileSchema.parse(input)).eq('id', userId).select('id'));
    return null;
  });
}
