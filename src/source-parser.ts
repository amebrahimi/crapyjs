import path from 'node:path'
import { parse as parseBabel, type ParserOptions, type ParserPlugin, type ParseResult } from '@babel/parser'
import type * as t from '@babel/types'

const TYPESCRIPT_EXTENSIONS = new Set(['.ts', '.mts', '.cts'])
const JAVASCRIPT_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx'])

/** Every extension this tool can parse, and therefore every extension it analyzes. */
export const SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([
  ...JAVASCRIPT_EXTENSIONS, ...TYPESCRIPT_EXTENSIONS, '.tsx'
])

const PARSE_OPTIONS: ParserOptions = {
  sourceType: 'unambiguous',
  errorRecovery: false,
  allowReturnOutsideFunction: true,
  allowAwaitOutsideFunction: true,
  allowSuperOutsideMethod: true,
  allowUndeclaredExports: true
}

/**
 * Parses a source file into a Babel AST. Only syntax is needed, so no module
 * resolution or type checking happens and a file can be read on its own.
 *
 * @param filePath decides which syntax plugins are enabled
 * @param source file contents
 * @returns the Babel File node
 */
export function parseSource (filePath: string, source: string): ParseResult<t.File> {
  const plugins = pluginsFor(filePath)
  try {
    return parseBabel(source, { ...PARSE_OPTIONS, sourceFilename: filePath, plugins })
  } catch (error) {
    throw new Error(`Unable to parse ${filePath}: ${(error as Error).message}`)
  }
}

function pluginsFor (filePath: string): ParserPlugin[] {
  const extension = path.extname(filePath)
  if (extension === '.tsx') {
    return ['typescript', 'jsx', 'decorators-legacy']
  }
  if (TYPESCRIPT_EXTENSIONS.has(extension)) {
    return ['typescript', 'decorators-legacy']
  }
  if (JAVASCRIPT_EXTENSIONS.has(extension)) {
    return ['jsx', 'decorators-legacy']
  }
  throw new Error(`Unsupported source file: ${filePath}`)
}
