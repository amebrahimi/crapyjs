import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { run, usage, maxCrap, thresholdExceeded } from '../src/main.js'
import { DEFAULT_THRESHOLD } from '../src/crap-score.js'
import { withTempDir, write, collector, fakeExecutor, istanbulReport } from './helpers/fixtures.js'

test('usage documents every supported form', () => {
  const text = usage()
  for (const form of ['--changed', '--help', '--threshold', '--no-coverage', 'crapyjs']) {
    assert.match(text, new RegExp(form.replace('--', '--')))
  }
  assert.ok(text.endsWith('\n'))
})

test('the default threshold is eight', () => {
  assert.equal(DEFAULT_THRESHOLD, 8)
})

test('maxCrap ignores unknown scores and defaults to zero', () => {
  assert.equal(maxCrap([]), 0)
  assert.equal(maxCrap([{ crapScore: null }]), 0)
  assert.equal(maxCrap([{ crapScore: 3 }, { crapScore: null }, { crapScore: 9.5 }]), 9.5)
})

test('the threshold is exceeded only above it', () => {
  assert.equal(thresholdExceeded(8, 8), false)
  assert.equal(thresholdExceeded(8.01, 8), true)
  assert.equal(thresholdExceeded(0, 8), false)
})

test('run wires a real coverage runner onto the given executor', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    const executor = fakeExecutor(async () => {
      await write(path.join(dir, 'coverage/coverage-final.json'),
        istanbulReport(file, [{ name: 'run', line: 1, endLine: 1, statements: [1] }]))
      return 0
    })
    const out = collector()

    const code = await run([], { projectRoot: dir, out, err: collector(), executor })

    assert.equal(code, 0)
    assert.equal(executor.calls.length, 1)
    assert.match(executor.calls[0].command.join(' '), /c8/)
    assert.match(out.text, /100\.0%/)
  })
})

test('run passes a custom coverage command through', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    const executor = fakeExecutor(0)

    await run(['--coverage-command=npm run cov'], { projectRoot: dir, out: collector(), err: collector(), executor })

    assert.deepEqual(executor.calls[0].command, ['npm', 'run', 'cov'])
  })
})

test('run reads a custom coverage report location', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    await write(path.join(dir, 'out/cov.json'),
      istanbulReport(file, [{ name: 'run', line: 1, endLine: 1, statements: [1] }]))
    const out = collector()

    const code = await run(['--no-coverage', '--coverage-file=out/cov.json'], {
      projectRoot: dir,
      out,
      err: collector(),
      executor: fakeExecutor(0)
    })

    assert.equal(code, 0)
    assert.match(out.text, /100\.0%/)
  })
})
