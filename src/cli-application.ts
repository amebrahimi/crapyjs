import { analyzeProject, type AnalyzeProjectResult } from './analyze-project.js'
import { CliMode, parseArguments, type CliSettings } from './cli-arguments-parser.js'
import { formatReport } from './report-formatter.js'
import { UsageError } from './usage-error.js'
import { usage } from './usage.js'
import type { CommandExecutor } from './command-executor.js'
import type { CoverageGenerator } from './coverage-runner.js'

export const EXIT_SUCCESS = 0
export const EXIT_USAGE_ERROR = 1
export const EXIT_THRESHOLD_EXCEEDED = 2

/** Anything text can be written to, such as a stdio stream. */
export interface Writer {
  write (text: string): unknown
}

export interface CliApplicationOptions {
  projectRoot: string
  out: Writer
  err: Writer
  coverageRunner?: CoverageGenerator | undefined
  executor?: CommandExecutor | undefined
}

/** Turns a command line into printed output and an exit code. */
export class CliApplication {
  private readonly projectRoot: string
  private readonly out: Writer
  private readonly err: Writer
  private readonly coverageRunner: CoverageGenerator | undefined
  private readonly executor: CommandExecutor | undefined

  constructor ({ projectRoot, out, err, coverageRunner, executor }: CliApplicationOptions) {
    this.projectRoot = projectRoot
    this.out = out
    this.err = err
    this.coverageRunner = coverageRunner
    this.executor = executor
  }

  /**
   * @param argv arguments without the node and script entries
   * @returns 0 on success, 1 on usage error, 2 above the threshold
   */
  async execute (argv: readonly string[]): Promise<number> {
    let settings: CliSettings
    try {
      settings = parseArguments(argv)
    } catch (error) {
      return this.reportUsageError(error)
    }

    if (settings.mode === CliMode.HELP) {
      this.out.write(usage())
      return EXIT_SUCCESS
    }
    return this.report(await this.analyze(settings))
  }

  private analyze (settings: CliSettings): Promise<AnalyzeProjectResult> {
    return analyzeProject({
      projectRoot: this.projectRoot,
      paths: settings.fileArgs,
      changed: settings.mode === CliMode.CHANGED_SRC,
      threshold: settings.threshold,
      runCoverage: settings.runCoverage,
      ...(settings.coverageFile ? { coverageFile: settings.coverageFile } : {}),
      ...(settings.coverageCommand ? { coverageCommand: settings.coverageCommand } : {}),
      ...(this.coverageRunner ? { coverageRunner: this.coverageRunner } : {}),
      ...(this.executor ? { executor: this.executor } : {}),
      onWarning: (warning: string) => this.err.write(`${warning}\n`)
    })
  }

  private report (result: AnalyzeProjectResult): number {
    if (result.metrics.length === 0) {
      this.out.write('No source files to analyze.\n')
      return EXIT_SUCCESS
    }

    this.out.write(formatReport(result.metrics))

    if (result.thresholdExceeded) {
      this.err.write(`CRAP threshold exceeded: ${result.maxCrap.toFixed(1)} > ${result.threshold.toFixed(1)}\n`)
      return EXIT_THRESHOLD_EXCEEDED
    }
    return EXIT_SUCCESS
  }

  /** A malformed command line is the user's problem; anything else is a bug and propagates. */
  private reportUsageError (error: unknown): number {
    if (!(error instanceof UsageError)) {
      throw error
    }
    this.err.write(`${error.message}\n`)
    this.out.write(usage())
    return EXIT_USAGE_ERROR
  }
}
