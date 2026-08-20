import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { CliApplication, type Writer } from '../src/cli-application.js'
import type { CoverageGenerator } from '../src/coverage-runner.js'
import { withTempDir, write, collector, istanbulReport } from './helpers/fixtures.js'

/** A coverage runner that records its calls and can plant a report. */
interface FakeRunner extends CoverageGenerator {
  readonly roots: string[]
}

function fakeRunner (onRun: (root: string) => Promise<void> = async () => {}): FakeRunner {
  const roots: string[] = []
  return {
    roots,
    async generateCoverage (root: string) {
      roots.push(root)
      await onRun(root)
    }
  }
}

const app = (projectRoot: string, coverageRunner: CoverageGenerator, out: Writer, err: Writer): CliApplication =>
  new CliApplication({ projectRoot, out, err, coverageRunner })

test('prints usage for --help and exits successfully', async () => {
  const out = collector()
  const err = collector()

  assert.equal(await app('/nowhere', fakeRunner(), out, err).execute(['--help']), 0)
  assert.match(out.text, /Usage:/)
  assert.equal(err.text, '')
})

test('prints the error and usage on invalid usage', async () => {
  const out = collector()
  const err = collector()

  assert.equal(await app('/nowhere', fakeRunner(), out, err).execute(['--changed', 'src/a.js']), 1)
  assert.match(err.text, /--changed cannot be combined with file arguments/)
  assert.match(out.text, /Usage:/)
})

test('reports an empty selection and exits successfully', async () => {
  await withTempDir(async (dir) => {
    const out = collector()
    const runner = fakeRunner()

    assert.equal(await app(dir, runner, out, collector()).execute([]), 0)
    assert.equal(out.text, 'No source files to analyze.\n')
    assert.deepEqual(runner.roots, [])
  })
})

test('runs coverage, prints the report and exits successfully below the threshold', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run (a) { return a ? 1 : 2 }')
    const runner = fakeRunner(async (root) => {
      await write(path.join(root, 'coverage/coverage-final.json'),
        istanbulReport(file, [{ name: 'run', line: 1, endLine: 1, statements: [1] }]))
    })
    const out = collector()
    const err = collector()

    assert.equal(await app(dir, runner, out, err).execute([]), 0)
    assert.deepEqual(runner.roots, [path.resolve(dir)])
    assert.match(out.text, /CRAP Report/)
    assert.match(out.text, /run\s+src.sample\.js\s+2\s+100\.0%\s+2\.0/)
    assert.equal(err.text, '')
  })
})

test('exits with the threshold code when the worst score is too high', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), [
      'export function risky (a, b, c) {',
      '  if (a) { return 1 }',
      '  if (b) { return 2 }',
      '  if (c) { return 3 }',
      '  return 4',
      '}'
    ].join('\n'))
    const runner = fakeRunner(async (root) => {
      await write(path.join(root, 'coverage/coverage-final.json'),
        istanbulReport(file, [{ name: 'risky', line: 1, endLine: 6, statements: [0, 0, 0, 0] }]))
    })
    const err = collector()

    assert.equal(await app(dir, runner, collector(), err).execute([]), 2)
    assert.equal(err.text, 'CRAP threshold exceeded: 20.0 > 8.0\n')
  })
})

test('honours a raised threshold', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), [
      'export function risky (a, b, c) {',
      '  if (a) { return 1 }',
      '  if (b) { return 2 }',
      '  if (c) { return 3 }',
      '  return 4',
      '}'
    ].join('\n'))
    const runner = fakeRunner(async (root) => {
      await write(path.join(root, 'coverage/coverage-final.json'),
        istanbulReport(file, [{ name: 'risky', line: 1, endLine: 6, statements: [0, 0, 0, 0] }]))
    })

    assert.equal(await app(dir, runner, collector(), collector()).execute(['--threshold=20']), 0)
  })
})

test('warns and reports N/A when the coverage report is missing', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    const out = collector()
    const err = collector()

    assert.equal(await app(dir, fakeRunner(), out, err).execute([]), 0)
    assert.match(err.text, /Warning: coverage report not found at .*coverage-final\.json\. Coverage will be N\/A\./)
    assert.match(out.text, /run\s+src.sample\.js\s+1\s+N\/A\s+N\/A/)
  })
})

test('skips the coverage run when asked to', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    await write(path.join(dir, 'coverage/coverage-final.json'),
      istanbulReport(file, [{ name: 'run', line: 1, endLine: 1, statements: [1] }]))
    const runner = fakeRunner()
    const out = collector()

    assert.equal(await app(dir, runner, out, collector()).execute(['--no-coverage']), 0)
    assert.deepEqual(runner.roots, [])
    assert.match(out.text, /100\.0%/)
  })
})

test('expands a directory argument to its src tree', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'packages/app/package.json'), '{}')
    await write(path.join(dir, 'packages/app/src/kept.js'), 'export function kept () { return 1 }')
    await write(path.join(dir, 'packages/app/other/skipped.js'), 'export function skipped () { return 1 }')
    const out = collector()

    assert.equal(await app(dir, fakeRunner(), out, collector()).execute(['packages/app']), 0)
    assert.match(out.text, /kept/)
    assert.doesNotMatch(out.text, /skipped/)
  })
})

test('analyses an explicit file outside of src', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'lib/loose.js'), 'export function loose () { return 1 }')
    const out = collector()

    assert.equal(await app(dir, fakeRunner(), out, collector()).execute(['lib/loose.js']), 0)
    assert.match(out.text, /loose/)
  })
})

test('generates coverage once per package root', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'package.json'), '{}')
    await write(path.join(dir, 'packages/a/package.json'), '{}')
    await write(path.join(dir, 'packages/a/src/one.js'), 'export function one () { return 1 }')
    await write(path.join(dir, 'packages/a/src/two.js'), 'export function two () { return 2 }')
    await write(path.join(dir, 'src/root.js'), 'export function root () { return 3 }')
    const runner = fakeRunner()

    assert.equal(await app(dir, runner, collector(), collector()).execute(['packages/a', '.']), 0)
    assert.deepEqual(runner.roots.slice().sort(), [path.join(dir, 'packages/a'), path.resolve(dir)].sort())
  })
})

test('deduplicates repeated path arguments', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    const out = collector()

    assert.equal(await app(dir, fakeRunner(), out, collector()).execute(['src/sample.js', 'src/sample.js']), 0)
    assert.equal(out.text.match(/run\s+src/g)?.length, 1)
  })
})

test('analyses changed files only', async () => {
  await withTempDir(async (dir) => {
    const { initRepo, commitAll } = await import('./helpers/fixtures.js')
    await initRepo(dir)
    await write(path.join(dir, 'src/committed.js'), 'export function committed () { return 1 }')
    await commitAll(dir)
    await write(path.join(dir, 'src/fresh.js'), 'export function fresh () { return 1 }')
    const out = collector()

    assert.equal(await app(dir, fakeRunner(), out, collector()).execute(['--changed']), 0)
    assert.match(out.text, /fresh/)
    assert.doesNotMatch(out.text, /committed/)
  })
})

test('surfaces a coverage failure instead of printing a report', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    const runner = {
      async generateCoverage () {
        throw new Error('Coverage command failed with exit 1')
      }
    }

    await assert.rejects(() => app(dir, runner, collector(), collector()).execute([]), /Coverage command failed/)
  })
})
