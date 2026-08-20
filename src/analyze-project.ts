import { stat } from 'node:fs/promises'
import path from 'node:path'
import { analyzeFiles, type MethodMetric } from './crap-analyzer.js'
import { changedSourceFilesUnderSrc } from './changed-file-detector.js'
import { CoverageRunner, type CoverageGenerator } from './coverage-runner.js'
import { DEFAULT_COVERAGE_FILE } from './istanbul-coverage-parser.js'
import { DEFAULT_THRESHOLD } from './crap-score.js'
import { findSourceFilesUnderSrc, comparePaths } from './source-file-finder.js'
import { byCrapDescending, type ScoredMetric } from './metric-order.js'
import { groupByPackageRoot } from './package-root.js'
import { processCommandExecutor, type CommandExecutor } from './command-executor.js'

export interface AnalyzeProjectOptions {
  /** Root to analyze, defaults to the process cwd. */
  projectRoot?: string
  /** Explicit files or directories; empty means all of `src/`. */
  paths?: readonly string[]
  /** Analyze only the files git reports as changed. */
  changed?: boolean
  /** Failing score, defaults to 8. */
  threshold?: number
  /** Regenerate coverage before analyzing. */
  runCoverage?: boolean
  /** Report path relative to each package root. */
  coverageFile?: string
  /** Command that regenerates coverage. */
  coverageCommand?: readonly string[]
  /** Pre-built runner; overrides `coverageCommand` and `executor`. */
  coverageRunner?: CoverageGenerator
  /** Command executor used to build the default runner. */
  executor?: CommandExecutor
  /** Receives non-fatal problems, such as a missing coverage report. */
  onWarning?: (warning: string) => void
}

export interface AnalyzeProjectResult {
  metrics: MethodMetric[]
  /** The worst known score, or zero when nothing could be scored. */
  maxCrap: number
  threshold: number
  thresholdExceeded: boolean
}

/**
 * The library entry point: selects files, refreshes coverage per package and
 * scores every function it finds.
 */
export async function analyzeProject ({
  projectRoot = process.cwd(),
  paths = [],
  changed = false,
  threshold = DEFAULT_THRESHOLD,
  runCoverage = true,
  coverageFile = DEFAULT_COVERAGE_FILE,
  coverageCommand,
  coverageRunner,
  executor = processCommandExecutor,
  onWarning = () => {}
}: AnalyzeProjectOptions = {}): Promise<AnalyzeProjectResult> {
  const root = path.resolve(projectRoot)
  const files = await selectFiles(root, { paths, changed })
  const runner = coverageRunner ?? new CoverageRunner({
    executor,
    ...(coverageCommand ? { command: coverageCommand } : {})
  })

  const metrics: MethodMetric[] = []
  for (const [packageRoot, packageFiles] of await groupByPackageRoot(root, files)) {
    if (runCoverage) {
      await runner.generateCoverage(packageRoot)
    }
    const report = path.resolve(packageRoot, coverageFile)
    if (!await exists(report)) {
      onWarning(`Warning: coverage report not found at ${report}. Coverage will be N/A.`)
    }
    metrics.push(...await analyzeFiles({ packageRoot, files: packageFiles, coverageFile: report }))
  }

  const worst = maxCrap(metrics)
  return {
    metrics: metrics.sort(byCrapDescending),
    maxCrap: worst,
    threshold,
    thresholdExceeded: thresholdExceeded(worst, threshold)
  }
}

/** The worst known score, or zero when nothing could be scored. */
export function maxCrap (metrics: readonly ScoredMetric[]): number {
  let max = 0
  for (const metric of metrics) {
    if (metric.crapScore !== null && metric.crapScore !== undefined) {
      max = Math.max(max, metric.crapScore)
    }
  }
  return max
}

export function thresholdExceeded (max: number, threshold: number = DEFAULT_THRESHOLD): boolean {
  return max > threshold
}

async function selectFiles (
  root: string,
  { paths, changed }: { paths: readonly string[], changed: boolean }
): Promise<string[]> {
  if (changed) {
    return changedSourceFilesUnderSrc(root)
  }
  if (paths.length === 0) {
    return findSourceFilesUnderSrc(root)
  }
  return expandPaths(root, paths)
}

/** A file argument is analyzed directly; a directory argument means its `src/` tree. */
async function expandPaths (root: string, paths: readonly string[]): Promise<string[]> {
  const files = new Set<string>()
  for (const argument of paths) {
    const target = path.resolve(root, argument)
    if (await isDirectory(target)) {
      for (const file of await findSourceFilesUnderSrc(target)) {
        files.add(file)
      }
      continue
    }
    files.add(target)
  }
  return [...files].sort(comparePaths)
}

async function isDirectory (target: string): Promise<boolean> {
  try {
    return (await stat(target)).isDirectory()
  } catch {
    return false
  }
}

async function exists (target: string): Promise<boolean> {
  try {
    await stat(target)
    return true
  } catch {
    return false
  }
}
