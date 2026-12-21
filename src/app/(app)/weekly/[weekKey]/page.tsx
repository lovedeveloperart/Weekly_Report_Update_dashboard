import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loadWeeklyContext } from '@/lib/weekly/load';
import { renderWeekly } from '@/components/weekly/weekly-page';

const WEEK_KEY_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

export async function generateMetadata({ params }: { params: Promise<{ weekKey: string }> }): Promise<Metadata> {
  return { title: `Weekly Review ${(await params).weekKey}` };
}

/**
 * A specific week. Viewers asking for a draft or unknown week are sent back to /weekly without
 * revealing whether a draft exists (RLS returns nothing either way).
 */
export default async function WeeklyWeekPage({ params }: { params: Promise<{ weekKey: string }> }) {
  const { weekKey } = await params;
  const ctx = await loadWeeklyContext();
  if (!ctx) redirect('/login');
  if (!WEEK_KEY_RE.test(weekKey)) redirect('/weekly');
  return renderWeekly(ctx, { kind: 'snapshot', weekKey }, null);
}
