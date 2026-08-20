import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { analyzeProject } from '../src/analyze-project.js'
import { withTempDir, write, istanbulReport } from './helpers/fixtures.js'

test('analyses the whole src tree and summarises the worst score', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), [
      'export function risky (a, b) {',
      '  if (a) { return 1 }',
      '  if (b) { return 2 }',
      '  return 3',
      '}'
    ].join('\n'))
    await write(path.join(dir, 'coverage/coverage-final.json'),
      istanbulReport(file, [{ name: 'risky', line: 1, endLine: 5, statements: [0, 0, 0] }]))

    const result = await analyzeProject({ projectRoot: dir, runCoverage: false })

    assert.equal(result.metrics.length, 1)
    assert.equal(result.maxCrap, 12)
    assert.equal(result.threshold, 8)
    assert.equal(result.thresholdExceeded, true)
  })
})

test('accepts explicit paths and reports no metrics for an empty selection', async () => {
  await withTempDir(async (dir) => {
    const result = await analyzeProject({ projectRoot: dir, paths: ['src'], runCoverage: false })

    assert.deepEqual(result.metrics, [])
    assert.equal(result.maxCrap, 0)
    assert.equal(result.thresholdExceeded, false)
  })
})

test('reports missing coverage through the warning hook', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    const warnings: string[] = []

    await analyzeProject({ projectRoot: dir, runCoverage: false, onWarning: (w) => warnings.push(w) })

    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /coverage report not found/)
  })
})

test('does not warn when coverage generation is skipped and a report exists', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')
    await write(path.join(dir, 'coverage/coverage-final.json'),
      istanbulReport(file, [{ name: 'run', line: 1, endLine: 1, statements: [1] }]))
    const warnings: string[] = []

    const result = await analyzeProject({ projectRoot: dir, runCoverage: false, onWarning: (w) => warnings.push(w) })

    assert.deepEqual(warnings, [])
    assert.equal(result.metrics[0].coveragePercent, 100)
  })
})

test('honours a custom threshold', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run (a) { return a ? 1 : 2 }')
    await write(path.join(dir, 'coverage/coverage-final.json'),
      istanbulReport(file, [{ name: 'run', line: 1, endLine: 1, statements: [0] }]))

    const strict = await analyzeProject({ projectRoot: dir, runCoverage: false, threshold: 1 })
    const lenient = await analyzeProject({ projectRoot: dir, runCoverage: false, threshold: 100 })

    assert.equal(strict.thresholdExceeded, true)
    assert.equal(lenient.thresholdExceeded, false)
  })
})
