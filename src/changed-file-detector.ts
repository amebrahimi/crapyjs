import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { isSourceFile, comparePaths } from './source-file-finder.js'

const exec = promisify(execFile)

/** Every added, modified, renamed or untracked source file in the repository, sorted by path. */
export async function changedSourceFiles (projectRoot: string): Promise<string[]> {
  const root = path.resolve(projectRoot)
  const output = await gitStatus(root)

  const files: string[] = []
  for (const line of output.split(/\r?\n/)) {
    const file = fileFromStatusLine(root, line)
    if (file !== null) {
      files.push(file)
    }
  }
  return files.sort(comparePaths)
}

/** The changed source files that live under `<projectRoot>/src`. */
export async function changedSourceFilesUnderSrc (projectRoot: string): Promise<string[]> {
  const src = path.join(path.resolve(projectRoot), 'src') + path.sep
  const changed = await changedSourceFiles(projectRoot)
  return changed.filter((file) => file.startsWith(src))
}

async function gitStatus (root: string): Promise<string> {
  try {
    // -uall lists untracked files individually; git otherwise collapses a
    // brand new directory into a single entry and its files would be missed.
    const { stdout } = await exec('git', ['-C', root, 'status', '--porcelain', '-uall'])
    return stdout
  } catch (error) {
    const failure = error as { stderr?: string, stdout?: string, message?: string }
    const detail = (failure.stderr || failure.stdout || failure.message || '').trim()
    throw new Error(`git status failed: ${detail}`)
  }
}

function fileFromStatusLine (root: string, line: string): string | null {
  if (!isCandidateLine(line)) {
    return null
  }
  const target = statusPath(renameTarget(line.slice(3).trim()))
  if (!isSourceFile(target)) {
    return null
  }
  return path.resolve(root, target)
}

/** A porcelain line needs two status characters, a separator and at least one path character. */
export function isCandidateLine (line: unknown): boolean {
  if (typeof line !== 'string' || line.trim() === '') {
    return false
  }
  return line.length >= 4
}

/** For a rename, git reports `old -> new`; only the new path still exists. */
export function renameTarget (pathPart: string): string {
  const index = pathPart.indexOf(' -> ')
  if (index < 0) {
    return pathPart
  }
  return pathPart.slice(index + 4)
}

/** Git quotes and C-escapes paths containing unusual characters. */
export function statusPath (pathPart: string): string {
  if (!pathPart.startsWith('"') || !pathPart.endsWith('"') || pathPart.length < 2) {
    return pathPart
  }
  return unescapeC(pathPart.slice(1, -1))
}

const SIMPLE_ESCAPES: Record<string, number> = {
  a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, '"': 34, '\\': 92
}

function unescapeC (text: string): string {
  const bytes: number[] = []
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index] as string
    if (character !== '\\') {
      bytes.push(...Buffer.from(character, 'utf8'))
      continue
    }
    index += readEscape(text, index, bytes)
  }
  return Buffer.from(bytes).toString('utf8')
}

/** Appends the bytes of one escape sequence and returns how many characters it spanned. */
function readEscape (text: string, index: number, bytes: number[]): number {
  const next = text[index + 1]
  const simple = next === undefined ? undefined : SIMPLE_ESCAPES[next]
  if (simple !== undefined) {
    bytes.push(simple)
    return 1
  }
  const octal = text.slice(index + 1, index + 4)
  if (/^[0-7]{3}$/.test(octal)) {
    bytes.push(parseInt(octal, 8))
    return 3
  }
  bytes.push(...Buffer.from(next ?? '', 'utf8'))
  return 1
}
