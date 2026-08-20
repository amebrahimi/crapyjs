import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { CoverageRunner, DEFAULT_COVERAGE_COMMAND } from '../src/coverage-runner.js'
import { withTempDir, write, fakeExecutor } from './helpers/fixtures.js'

test('runs the default coverage command in the package root', async () => {
  await withTempDir(async (dir) => {
    const executor = fakeExecutor(0)
    await new CoverageRunner({ executor }).generateCoverage(dir)

    assert.equal(executor.calls.length, 1)
    assert.deepEqual(executor.calls[0].command, DEFAULT_COVERAGE_COMMAND)
    assert.equal(executor.calls[0].cwd, dir)
  })
})

test('runs a caller supplied command instead', async () => {
  await withTempDir(async (dir) => {
    const executor = fakeExecutor(0)
    await new CoverageRunner({ executor, command: ['npm', 'run', 'cov'] }).generateCoverage(dir)

    assert.deepEqual(executor.calls[0].command, ['npm', 'run', 'cov'])
  })
})

test('deletes stale coverage artifacts before running', async () => {
  await withTempDir(async (dir) => {
    const stale = await write(path.join(dir, 'coverage/coverage-final.json'), '{}')
    const staleCache = await write(path.join(dir, '.nyc_output/out.json'), '{}')

    const seen: boolean[] = []
    const executor = {
      async run () {
        seen.push(existsSync(stale), existsSync(staleCache))
        return 0
      }
    }

    await new CoverageRunner({ executor }).generateCoverage(dir)

    assert.deepEqual(seen, [false, false])
  })
})

test('tolerates missing coverage artifacts', async () => {
  await withTempDir(async (dir) => {
    await new CoverageRunner({ executor: fakeExecutor(0) }).generateCoverage(dir)
  })
})

test('fails when the coverage command fails', async () => {
  await withTempDir(async (dir) => {
    const runner = new CoverageRunner({ executor: fakeExecutor(3) })
    await assert.rejects(() => runner.generateCoverage(dir), /Coverage command failed with exit 3/)
  })
})
