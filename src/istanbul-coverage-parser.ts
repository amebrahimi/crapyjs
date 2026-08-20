import { readFile } from 'node:fs/promises'

/** The report c8, nyc, jest and vitest all know how to write. */
export const DEFAULT_COVERAGE_FILE = 'coverage/coverage-final.json'

/** Covered and missed statement counts for one function. */
export interface CoverageCounter {
  missed: number
  covered: number
}

/** Counters keyed by `<absolute file>#<function name>:<declaration line>`. */
export type CoverageMap = Map<string, CoverageCounter>

interface IstanbulLocation {
  start?: { line?: number }
  end?: { line?: number }
}

interface IstanbulFunction {
  name?: string
  decl?: IstanbulLocation
  loc?: IstanbulLocation
}

interface IstanbulFileCoverage {
  path?: string
  fnMap?: Record<string, IstanbulFunction>
  f?: Record<string, number>
  statementMap?: Record<string, IstanbulLocation>
  s?: Record<string, number>
}

/** A statement's start line together with how often it ran. */
interface StatementHits {
  line: number
  hits: number
}

/**
 * Reads an istanbul `coverage-final.json` into per-function statement counts.
 *
 * @param coverageFile path to the report
 * @returns counters keyed by file, function name and declaration line
 */
export async function parseCoverage (coverageFile: string | null | undefined): Promise<CoverageMap> {
  const report = await readReport(coverageFile)
  const coverage: CoverageMap = new Map()
  for (const [key, entry] of Object.entries(report)) {
    readFileEntry(entry.path ?? key, entry, coverage)
  }
  return coverage
}

/** Covered fraction of a counter pair, in percent. Zero when nothing was counted. */
export function coveragePercent (counter: CoverageCounter | null | undefined): number {
  const total = (counter?.missed ?? 0) + (counter?.covered ?? 0)
  if (total === 0) {
    return 0
  }
  return ((counter as CoverageCounter).covered * 100) / total
}

/** An absent report is not an error; the caller reports coverage as N/A instead. */
async function readReport (coverageFile: string | null | undefined): Promise<Record<string, IstanbulFileCoverage>> {
  if (!coverageFile) {
    return {}
  }
  try {
    return (JSON.parse(await readFile(coverageFile, 'utf8')) as Record<string, IstanbulFileCoverage>) ?? {}
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {}
    }
    throw new Error(`Unable to parse coverage JSON: ${coverageFile}: ${(error as Error).message}`)
  }
}

function readFileEntry (filePath: string, entry: IstanbulFileCoverage, coverage: CoverageMap): void {
  const statements = statementLines(entry)
  for (const [id, fn] of Object.entries(entry.fnMap ?? {})) {
    addFunction({ filePath, fn, statements, hits: entry.f?.[id] ?? 0 }, coverage)
  }
}

function addFunction (
  { filePath, fn, statements, hits }: { filePath: string, fn: IstanbulFunction, statements: StatementHits[], hits: number },
  coverage: CoverageMap
): void {
  const line = declarationLine(fn)
  if (line === null) {
    return
  }
  const key = `${filePath}#${fn.name ?? '(anonymous)'}:${line}`
  if (!coverage.has(key)) {
    coverage.set(key, countStatements(fn, statements, hits))
  }
}

/** Statement start lines paired with their hit counts. */
function statementLines (entry: IstanbulFileCoverage): StatementHits[] {
  const lines: StatementHits[] = []
  for (const [id, location] of Object.entries(entry.statementMap ?? {})) {
    const line = location?.start?.line
    if (typeof line === 'number') {
      lines.push({ line, hits: entry.s?.[id] ?? 0 })
    }
  }
  return lines
}

function declarationLine (fn: IstanbulFunction): number | null {
  const line = fn.decl?.start?.line ?? fn.loc?.start?.line
  return typeof line === 'number' ? line : null
}

/**
 * Statement coverage for one function, taken from the statements inside its
 * body. A body without statements falls back to whether it ran at all.
 */
function countStatements (fn: IstanbulFunction, statements: StatementHits[], hits: number): CoverageCounter {
  const counter: CoverageCounter = { missed: 0, covered: 0 }
  for (const statement of statementsWithin(fn, statements)) {
    count(statement, counter)
  }
  if (counter.missed + counter.covered === 0) {
    return hits > 0 ? { missed: 0, covered: 1 } : { missed: 1, covered: 0 }
  }
  return counter
}

function statementsWithin (fn: IstanbulFunction, statements: StatementHits[]): StatementHits[] {
  const start = fn.loc?.start?.line ?? fn.decl?.start?.line ?? 0
  const end = fn.loc?.end?.line ?? start
  return statements.filter((statement) => statement.line >= start && statement.line <= end)
}

function count (statement: StatementHits, counter: CoverageCounter): void {
  if (statement.hits > 0) {
    counter.covered += 1
    return
  }
  counter.missed += 1
}
