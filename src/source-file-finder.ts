import { readdir } from 'node:fs/promises'
import type { Dirent } from 'node:fs'
import path from 'node:path'
import { SOURCE_EXTENSIONS } from './source-parser.js'

const SKIPPED_DIRECTORIES = new Set(['node_modules', 'coverage', '.nyc_output', 'dist'])

/** True for files this tool knows how to parse. Declaration files carry no code. */
export function isSourceFile (file: string): boolean {
  const base = path.basename(file)
  if (base.endsWith('.d.ts') || base.endsWith('.d.mts') || base.endsWith('.d.cts')) {
    return false
  }
  return SOURCE_EXTENSIONS.has(path.extname(base))
}

/** All source files under `<root>/src`, sorted by path. Empty when there is no src directory. */
export async function findSourceFilesUnderSrc (root: string): Promise<string[]> {
  return findSourceFilesUnder(path.join(path.resolve(root), 'src'))
}

/** All source files under `directory`, sorted by path. Empty when the directory is missing. */
export async function findSourceFilesUnder (directory: string): Promise<string[]> {
  const found: string[] = []
  await collect(path.resolve(directory), found)
  return found.sort(comparePaths)
}

async function collect (directory: string, found: string[]): Promise<void> {
  for (const entry of await readEntries(directory)) {
    await collectEntry(path.join(directory, entry.name), entry, found)
  }
}

async function collectEntry (child: string, entry: Dirent, found: string[]): Promise<void> {
  if (entry.isDirectory()) {
    if (!isSkippedDirectory(entry.name)) {
      await collect(child, found)
    }
    return
  }
  if (entry.isFile() && isSourceFile(child)) {
    found.push(child)
  }
}

/** A missing directory holds no sources; only real read failures are raised. */
async function readEntries (directory: string): Promise<Dirent[]> {
  try {
    return await readdir(directory, { withFileTypes: true })
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return []
    }
    throw error
  }
}

function isSkippedDirectory (name: string): boolean {
  return SKIPPED_DIRECTORIES.has(name) || name.startsWith('.')
}

export function comparePaths (left: string, right: string): number {
  if (left === right) {
    return 0
  }
  return left < right ? -1 : 1
}
