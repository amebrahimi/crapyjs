import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseCoverage, coveragePercent, type CoverageCounter, type CoverageMap } from './istanbul-coverage-parser.js'
import { parseMethods, type MethodDescriptor } from './method-parser.js'
import { calculateCrap } from './crap-score.js'
import { byCrapDescending, type ScoredMetric } from './metric-order.js'

/** One scored function: what it is, how complex it is and how well it is covered. */
export interface MethodMetric extends ScoredMetric {
  name: string
  shortName: string
  /** Path relative to the package root, as printed in the report. */
  file: string
  filePath: string
  complexity: number
  coveragePercent: number | null
  crapScore: number | null
}

export interface AnalyzeFilesOptions {
  /** Root the reported paths are relative to. */
  packageRoot: string
  /** Absolute paths to analyze. */
  files: readonly string[]
  /** Istanbul report for this package, or null when there is none. */
  coverageFile: string | null
}

/** The parts of a method that decide which coverage entry describes it. */
export type CoverageLookupTarget = Pick<MethodDescriptor, 'name' | 'shortName' | 'startLine' | 'endLine'>

/** One coverage entry, resolved back to the function it describes. */
interface CoverageEntry {
  name: string
  line: number
  counter: CoverageCounter
}

/**
 * Combines complexity and coverage for every function in `files`.
 *
 * @returns metrics sorted by CRAP descending, unknown scores last
 */
export async function analyzeFiles ({ packageRoot, files, coverageFile }: AnalyzeFilesOptions): Promise<MethodMetric[]> {
  const coverage = await parseCoverage(coverageFile)
  const metrics: MethodMetric[] = []

  for (const file of files) {
    const source = await readSource(file)
    if (source === null) {
      continue
    }
    for (const method of parseMethods(file, source)) {
      metrics.push(measure(packageRoot, file, method, coverage))
    }
  }

  return metrics.sort(byCrapDescending)
}

function measure (packageRoot: string, file: string, method: MethodDescriptor, coverage: CoverageMap): MethodMetric {
  const percent = lookupCoverage(coverage, file, method)
  return {
    name: method.name,
    shortName: method.shortName,
    file: path.relative(packageRoot, file),
    filePath: file,
    complexity: method.complexity,
    coveragePercent: percent,
    crapScore: calculateCrap(method.complexity, percent)
  }
}

/**
 * Coverage for one parsed method, in percent, or null when the report has
 * nothing for it. Coverage tools name functions their own way, so an exact
 * match is tried first and progressively looser matches after it.
 */
export function lookupCoverage (coverage: CoverageMap, filePath: string, method: CoverageLookupTarget): number | null {
  const candidates = entriesFor(coverage, filePath)
  if (candidates.length === 0) {
    return null
  }

  const names = new Set([method.name, method.shortName])
  const named = candidates.filter((entry) => names.has(entry.name))

  const match = named.find((entry) => entry.line === method.startLine) ??
    candidates.find((entry) => entry.line === method.startLine) ??
    nearestWithinSpan(named, method)

  return match === null || match === undefined ? null : coveragePercent(match.counter)
}

function entriesFor (coverage: CoverageMap, filePath: string): CoverageEntry[] {
  const prefix = `${filePath}#`
  const entries: CoverageEntry[] = []
  for (const [key, counter] of coverage) {
    if (!key.startsWith(prefix)) {
      continue
    }
    const separator = key.lastIndexOf(':')
    const line = Number(key.slice(separator + 1))
    if (!Number.isInteger(line)) {
      continue
    }
    entries.push({ name: key.slice(prefix.length, separator), line, counter })
  }
  return entries
}

function nearestWithinSpan (entries: CoverageEntry[], method: CoverageLookupTarget): CoverageEntry | null {
  let nearest: CoverageEntry | null = null
  let nearestDistance = Number.POSITIVE_INFINITY

  for (const entry of entries) {
    if (entry.line < method.startLine || entry.line > method.endLine) {
      continue
    }
    const distance = Math.abs(entry.line - method.startLine)
    if (distance < nearestDistance) {
      nearestDistance = distance
      nearest = entry
    }
  }
  return nearest
}

async function readSource (file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw new Error(`Unable to read ${file}: ${(error as Error).message}`)
  }
}
