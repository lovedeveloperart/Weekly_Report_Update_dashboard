/** Mirrors the eligibility rule in publish_weekly_snapshot (the database is authoritative). */
export function isCarryOverEligible(
  item: { status: string; workstreamStatus: string; lastCarriedWeekKey: string | null },
  weekKey: string,
): boolean {
  return (
    ['todo', 'in_progress', 'blocked', 'open'].includes(item.status) &&
    ['active', 'maintenance'].includes(item.workstreamStatus) &&
    item.lastCarriedWeekKey !== weekKey
  );
}
