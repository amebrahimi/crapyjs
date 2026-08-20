/** The score above which a run fails, matching the original CRAP4J default. */
export const DEFAULT_THRESHOLD = 8

/**
 * CRAP = CC^2 * (1 - coverage)^3 + CC
 *
 * @param complexity cyclomatic complexity, at least 1
 * @param coveragePercent covered fraction in 0..100, or null when unknown
 * @returns the score, or null when coverage is unknown
 */
export function calculateCrap (complexity: number, coveragePercent: number | null | undefined): number | null {
  if (coveragePercent === null || coveragePercent === undefined) {
    return null
  }
  const cc = complexity
  const uncovered = 1 - (coveragePercent / 100)
  return (cc * cc * uncovered * uncovered * uncovered) + cc
}
