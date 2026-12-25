// A coach plan is "waiting" when it's for this week or later (or is a review
// with no plan week). Older ones are past and never light a dot or a count.
// One rule, used by the Train dot, the Review count, the Review page and
// Start a new week, so they can't disagree.
export function stillWaiting(now: number = Date.now()): string {
  return `plan_week_start.is.null,plan_week_start.gte.${new Date(now - 8 * 86_400_000).toISOString().slice(0, 10)}`;
}
