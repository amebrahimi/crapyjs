import { UsageError } from './usage-error.js'
import { DEFAULT_THRESHOLD } from './crap-score.js'

export const CliMode = Object.freeze({
  HELP: 'HELP',
  ALL_SRC: 'ALL_SRC',
  CHANGED_SRC: 'CHANGED_SRC',
  EXPLICIT_FILES: 'EXPLICIT_FILES'
})

export type CliMode = typeof CliMode[keyof typeof CliMode]

/** What one command line asks for. */
export interface CliSettings {
  mode: CliMode
  /** Explicit file and directory arguments; empty in every other mode. */
  fileArgs: string[]
  threshold: number
  runCoverage: boolean
  coverageCommand: string[] | null
  coverageFile: string | null
}

/** The settings under construction, plus the flags that only pick the mode. */
interface ParseState {
  help: boolean
  changed: boolean
  fileArgs: string[]
  threshold: number
  runCoverage: boolean
  coverageCommand: string[] | null
  coverageFile: string | null
}

type Toggle = (state: ParseState) => void

interface Option {
  flag: string
  apply (state: ParseState, value: string): void
}

/**
 * Parses argv into the run configuration. Unknown flags are ignored so that a
 * flag added later never turns into a file argument.
 *
 * @param argv arguments without the node and script entries
 * @throws {UsageError} when a flag is malformed or the flags contradict each other
 */
export function parseArguments (argv: readonly string[] = []): CliSettings {
  const state: ParseState = {
    help: false,
    changed: false,
    fileArgs: [],
    threshold: DEFAULT_THRESHOLD,
    runCoverage: true,
    coverageCommand: null,
    coverageFile: null
  }

  for (let index = 0; index < argv.length; index += 1) {
    index += readArgument(argv, index, state)
  }
  return settingsOf(state)
}

/** Applies one argument to `state` and returns how many extra arguments it consumed. */
function readArgument (argv: readonly string[], index: number, state: ParseState): number {
  const argument = argv[index] as string

  const toggle = TOGGLES.get(argument)
  if (toggle !== undefined) {
    toggle(state)
    return 0
  }

  const option = optionFor(argument)
  if (option !== undefined) {
    const [value, consumed] = optionValue(argv, index, option.flag)
    option.apply(state, value)
    return consumed
  }

  if (!argument.startsWith('-')) {
    state.fileArgs.push(argument)
  }
  return 0
}

/** Help and changed only pick the mode, so they are dropped from the result. */
function settingsOf (state: ParseState): CliSettings {
  const mode = modeOf(state)
  return {
    mode,
    fileArgs: mode === CliMode.EXPLICIT_FILES ? state.fileArgs : [],
    threshold: state.threshold,
    runCoverage: state.runCoverage,
    coverageCommand: state.coverageCommand,
    coverageFile: state.coverageFile
  }
}

function modeOf (state: ParseState): CliMode {
  if (state.help) {
    return CliMode.HELP
  }
  if (state.changed && state.fileArgs.length > 0) {
    throw new UsageError('--changed cannot be combined with file arguments')
  }
  if (state.changed) {
    return CliMode.CHANGED_SRC
  }
  return state.fileArgs.length > 0 ? CliMode.EXPLICIT_FILES : CliMode.ALL_SRC
}

function optionFor (argument: string): Option | undefined {
  return OPTIONS.find((option) => argument === option.flag || argument.startsWith(`${option.flag}=`))
}

/** Reads `--flag=value` or `--flag value`, returning the value and args consumed. */
function optionValue (argv: readonly string[], index: number, flag: string): [string, number] {
  const argument = argv[index] as string
  if (argument.startsWith(`${flag}=`)) {
    return [argument.slice(flag.length + 1), 0]
  }
  const next = argv[index + 1]
  if (next === undefined || next.startsWith('--')) {
    throw new UsageError(`${flag} requires a value`)
  }
  return [next, 1]
}

function readThreshold (value: string, flag: string): number {
  const threshold = Number(value)
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new UsageError(`${flag} requires a non-negative number, got "${value}"`)
  }
  return threshold
}

function readCommand (value: string, flag: string): string[] {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    throw new UsageError(`${flag} requires a command to run`)
  }
  return parts
}

function readPath (value: string, flag: string): string {
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    throw new UsageError(`${flag} requires a path`)
  }
  return trimmed
}

const TOGGLES = new Map<string, Toggle>([
  ['--help', (state) => { state.help = true }],
  ['-h', (state) => { state.help = true }],
  ['--changed', (state) => { state.changed = true }],
  ['--no-coverage', (state) => { state.runCoverage = false }]
])

const OPTIONS: readonly Option[] = [
  {
    flag: '--threshold',
    apply (state, value) { state.threshold = readThreshold(value, this.flag) }
  },
  {
    flag: '--coverage-command',
    apply (state, value) { state.coverageCommand = readCommand(value, this.flag) }
  },
  {
    flag: '--coverage-file',
    apply (state, value) { state.coverageFile = readPath(value, this.flag) }
  }
]
