/** The part of a metric that decides where it sits in the report. */
export interface ScoredMetric {
  crapScore: number | null
}

/** True when a metric could not be scored because coverage was unknown. */
export function isUnscored (metric: ScoredMetric): boolean {
  return metric.crapScore === null || metric.crapScore === undefined
}

/** Orders metrics worst score first, with unscored methods last. */
export function byCrapDescending (left: ScoredMetric, right: ScoredMetric): number {
  if (isUnscored(left) || isUnscored(right)) {
    return unscoredLast(left, right)
  }
  return (right.crapScore as number) - (left.crapScore as number)
}

function unscoredLast (left: ScoredMetric, right: ScoredMetric): number {
  if (isUnscored(left) && isUnscored(right)) {
    return 0
  }
  return isUnscored(left) ? 1 : -1
}
