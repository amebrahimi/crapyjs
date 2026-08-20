import { rm } from 'node:fs/promises'
import path from 'node:path'
import { processCommandExecutor, type CommandExecutor } from './command-executor.js'

/** Wraps the project's own test script in c8, which writes an istanbul report. */
export const DEFAULT_COVERAGE_COMMAND: readonly string[] = Object.freeze([
  'npx', '--yes', 'c8', '--reporter=json', '--reports-dir=coverage', 'npm', 'test'
])

/** Artifacts of a previous run, deleted so that a stale report is never read as fresh. */
const STALE_ARTIFACTS = ['coverage', '.nyc_output']

/** Anything able to refresh the coverage report of one package. */
export interface CoverageGenerator {
  generateCoverage (packageRoot: string): Promise<void>
}

export interface CoverageRunnerOptions {
  executor?: CommandExecutor
  command?: readonly string[]
}

export class CoverageRunner implements CoverageGenerator {
  readonly executor: CommandExecutor
  readonly command: readonly string[]

  constructor ({ executor = processCommandExecutor, command = DEFAULT_COVERAGE_COMMAND }: CoverageRunnerOptions = {}) {
    this.executor = executor
    this.command = command
  }

  /**
   * Deletes stale coverage artifacts and regenerates coverage for one package.
   *
   * @param packageRoot directory holding the package to cover
   */
  async generateCoverage (packageRoot: string): Promise<void> {
    for (const artifact of STALE_ARTIFACTS) {
      await rm(path.join(packageRoot, artifact), { recursive: true, force: true })
    }

    const exit = await this.executor.run([...this.command], packageRoot)
    if (exit !== 0) {
      throw new Error(`Coverage command failed with exit ${exit}`)
    }
  }
}
