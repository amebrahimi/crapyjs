import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { withTempDir, write, istanbulReport } from './helpers/fixtures.js'

const exec = promisify(execFile)
const BIN = fileURLToPath(new URL('../bin/crapyjs.js', import.meta.url))

interface CrapyjsRun {
  code: number
  stdout: string
  stderr: string
}

async function crapyjs (cwd: string, args: string[]): Promise<CrapyjsRun> {
  try {
    const { stdout, stderr } = await exec(process.execPath, [BIN, ...args], { cwd })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const failed = error as { code?: number, stdout?: string, stderr?: string }
    return { code: failed.code ?? 1, stdout: failed.stdout ?? '', stderr: failed.stderr ?? '' }
  }
}

test('prints usage and exits zero for --help', async () => {
  const result = await crapyjs(process.cwd(), ['--help'])

  assert.equal(result.code, 0)
  assert.match(result.stdout, /Usage:/)
})

test('exits one on invalid usage', async () => {
  const result = await crapyjs(process.cwd(), ['--changed', 'src/index.js'])

  assert.equal(result.code, 1)
  assert.match(result.stderr, /--changed cannot be combined/)
})

test('analyses the working directory and exits two above the threshold', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), [
      'export function risky (a, b, c) {',
      '  if (a) { return 1 }',
      '  if (b) { return 2 }',
      '  if (c) { return 3 }',
      '  return 4',
      '}'
    ].join('\n'))
    await write(path.join(dir, 'coverage/coverage-final.json'),
      istanbulReport(file, [{ name: 'risky', line: 1, endLine: 6, statements: [0, 0, 0, 0] }]))

    const result = await crapyjs(dir, ['--no-coverage'])

    assert.equal(result.code, 2)
    assert.match(result.stdout, /risky/)
    assert.match(result.stderr, /CRAP threshold exceeded: 20\.0 > 8\.0/)
  })
})

test('exits zero when there is nothing to analyse', async () => {
  await withTempDir(async (dir) => {
    const result = await crapyjs(dir, ['--no-coverage'])

    assert.equal(result.code, 0)
    assert.match(result.stdout, /No source files to analyze\./)
  })
})
