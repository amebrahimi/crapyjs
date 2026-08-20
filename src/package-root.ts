import { stat } from 'node:fs/promises'
import path from 'node:path'

/**
 * The nearest ancestor directory of `file` that holds a package.json, never
 * looking above `workspaceRoot`. Falls back to the workspace root itself.
 */
export async function packageRootFor (workspaceRoot: string, file: string): Promise<string> {
  const root = path.resolve(workspaceRoot)
  let current: string | null = await startingDirectory(path.resolve(file))

  while (current !== null && isWithin(root, current)) {
    if (await exists(path.join(current, 'package.json'))) {
      return current
    }
    const parent: string = path.dirname(current)
    current = parent === current ? null : parent
  }
  return root
}

/** Groups files by package root, preserving the order in which roots are first seen. */
export async function groupByPackageRoot (workspaceRoot: string, files: readonly string[]): Promise<Map<string, string[]>> {
  const grouped = new Map<string, string[]>()
  for (const file of files) {
    const root = await packageRootFor(workspaceRoot, file)
    const group = grouped.get(root)
    if (group === undefined) {
      grouped.set(root, [file])
      continue
    }
    group.push(file)
  }
  return grouped
}

async function startingDirectory (file: string): Promise<string> {
  if (await isDirectory(file)) {
    return file
  }
  return path.dirname(file)
}

function isWithin (root: string, candidate: string): boolean {
  return candidate === root || candidate.startsWith(root + path.sep)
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
