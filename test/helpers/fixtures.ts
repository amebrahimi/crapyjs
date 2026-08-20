import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import type { CommandExecutor } from '../../src/command-executor.js'
import type { Writer } from '../../src/cli-application.js'

const exec = promisify(execFile)

/** Runs `fn` against a fresh temporary directory that is removed afterwards. */
export async function withTempDir<T> (fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(tmpdir(), 'crapyjs-'))
  try {
    return await fn(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** Writes `content` to `file`, creating parent directories as needed. */
export async function write (file: string, content: string): Promise<string> {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, content)
  return file
}

/** Initialises a git repository with a deterministic identity. */
export async function initRepo (dir: string): Promise<void> {
  await exec('git', ['-C', dir, 'init', '--initial-branch=main'])
  await exec('git', ['-C', dir, 'config', 'user.email', 'test@example.com'])
  await exec('git', ['-C', dir, 'config', 'user.name', 'test'])
}

export async function git (dir: string, ...args: string[]): Promise<{ stdout: string, stderr: string }> {
  return exec('git', ['-C', dir, ...args])
}

export async function commitAll (dir: string, message = 'init'): Promise<void> {
  await git(dir, 'add', '.')
  await git(dir, 'commit', '-m', message)
}

/** Collects everything written to it, standing in for a stdio stream. */
export interface Collector extends Writer {
  readonly text: string
  readonly lines: string[]
}

export function collector (): Collector {
  const chunks: string[] = []
  return {
    write (text: string) {
      chunks.push(text)
      return true
    },
    get text () {
      return chunks.join('')
    },
    get lines () {
      return chunks.join('').split('\n')
    }
  }
}

/** One recorded command run. */
export interface ExecutorCall {
  command: readonly string[]
  cwd: string
}

export interface FakeExecutor extends CommandExecutor {
  readonly calls: ExecutorCall[]
}

/** A CommandExecutor that records invocations instead of spawning processes. */
export function fakeExecutor (
  exitCode: number | ((command: readonly string[], cwd: string) => number | Promise<number>) = 0
): FakeExecutor {
  const calls: ExecutorCall[] = []
  return {
    calls,
    async run (command: readonly string[], cwd: string): Promise<number> {
      calls.push({ command, cwd })
      return typeof exitCode === 'function' ? exitCode(command, cwd) : exitCode
    }
  }
}

/** One function as it appears in a synthesized coverage report. */
export interface CoverageFunctionFixture {
  name: string
  line: number
  endLine?: number
  hits?: number
  /** Hit counts for consecutive statements starting at `line`. */
  statements?: number[]
}

/** Builds an istanbul coverage-final.json body for one file. */
export function istanbulReport (filePath: string, functions: readonly CoverageFunctionFixture[]): string {
  const statementMap: Record<string, unknown> = {}
  const s: Record<string, number> = {}
  const fnMap: Record<string, unknown> = {}
  const f: Record<string, number> = {}
  let statementId = 0

  functions.forEach((fn, index) => {
    fnMap[index] = {
      name: fn.name,
      decl: { start: { line: fn.line, column: 0 }, end: { line: fn.line, column: 10 } },
      loc: { start: { line: fn.line, column: 0 }, end: { line: fn.endLine ?? fn.line, column: 1 } }
    }
    f[index] = fn.hits ?? 1
    for (const [offset, hits] of (fn.statements ?? []).entries()) {
      const line = fn.line + offset
      statementMap[statementId] = { start: { line, column: 0 }, end: { line, column: 5 } }
      s[statementId] = hits
      statementId += 1
    }
  })

  return JSON.stringify({ [filePath]: { path: filePath, statementMap, s, fnMap, f, branchMap: {}, b: {} } })
}
