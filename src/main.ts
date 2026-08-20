import { CliApplication, type Writer } from './cli-application.js'
import type { CommandExecutor } from './command-executor.js'
import type { CoverageGenerator } from './coverage-runner.js'

export { usage } from './usage.js'
export { maxCrap, thresholdExceeded } from './analyze-project.js'

export interface RunOptions {
  /** Project to analyze, defaults to the process cwd. */
  projectRoot?: string
  /** Report sink. */
  out?: Writer
  /** Warning and error sink. */
  err?: Writer
  /** Overrides how coverage is generated. */
  coverageRunner?: CoverageGenerator
  /** Overrides how commands are spawned. */
  executor?: CommandExecutor
}

/**
 * Runs the command line against a project.
 *
 * @param argv arguments without the node and script entries
 * @returns the exit code
 */
export async function run (argv: readonly string[] = [], {
  projectRoot = process.cwd(),
  out = process.stdout,
  err = process.stderr,
  coverageRunner,
  executor
}: RunOptions = {}): Promise<number> {
  return new CliApplication({ projectRoot, out, err, coverageRunner, executor }).execute(argv)
}
