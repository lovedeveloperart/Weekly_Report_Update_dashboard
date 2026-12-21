/** Same scope as publish_weekly_snapshot (blueprint §1 invariant 3); used for previews and badges. */
const CARRYABLE_STATUSES = new Set(['todo', 'in_progress', 'blocked', 'open']);
const CARRYING_WORKSTREAMS = new Set(['active', 'maintenance']);

export function isCarryOverEligible(
  item: { status: string; workstreamStatus: string; lastCarriedWeekKey: string | null },
  weekKey: string,
): boolean {
  return (
    CARRYABLE_STATUSES.has(item.status) &&
    CARRYING_WORKSTREAMS.has(item.workstreamStatus) &&
    item.lastCarriedWeekKey !== weekKey
  );
}
