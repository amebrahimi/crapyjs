import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { analyzeFiles, lookupCoverage } from '../src/crap-analyzer.js'
import { withTempDir, write, istanbulReport } from './helpers/fixtures.js'

const FILE = '/repo/src/sample.js'
const descriptor = (over = {}) => ({ name: 'run', shortName: 'run', startLine: 10, endLine: 20, ...over })

test('prefers an exact file, name and line match', () => {
  const coverage = new Map([
    [`${FILE}#run:10`, { missed: 0, covered: 4 }],
    [`${FILE}#run:12`, { missed: 4, covered: 0 }]
  ])

  assert.equal(lookupCoverage(coverage, FILE, descriptor()), 100)
})

test('falls back to the unqualified method name', () => {
  const coverage = new Map([[`${FILE}#run:10`, { missed: 1, covered: 1 }]])

  assert.equal(lookupCoverage(coverage, FILE, descriptor({ name: 'Sample.run', shortName: 'run' })), 50)
})

test('falls back to any function declared on the same line', () => {
  const coverage = new Map([[`${FILE}#(anonymous_0):10`, { missed: 0, covered: 2 }]])

  assert.equal(lookupCoverage(coverage, FILE, descriptor()), 100)
})

test('falls back to the nearest same named entry inside the method span', () => {
  const coverage = new Map([
    [`${FILE}#run:18`, { missed: 0, covered: 1 }],
    [`${FILE}#run:12`, { missed: 1, covered: 3 }]
  ])

  assert.equal(lookupCoverage(coverage, FILE, descriptor()), 75)
})

test('ignores entries for other files and other names', () => {
  const coverage = new Map([
    ['/repo/src/other.js#run:10', { missed: 0, covered: 1 }],
    [`${FILE}#somethingElse:40`, { missed: 0, covered: 1 }]
  ])

  assert.equal(lookupCoverage(coverage, FILE, descriptor()), null)
})

test('reports unknown coverage as null', () => {
  assert.equal(lookupCoverage(new Map(), FILE, descriptor()), null)
})

test('analyses files into metrics sorted by crap descending with N/A last', async () => {
  await withTempDir(async (dir) => {
    const covered = await write(path.join(dir, 'src/covered.js'), [
      'export function safe (a) {',
      '  return a ? 1 : 2',
      '}'
    ].join('\n'))
    const risky = await write(path.join(dir, 'src/risky.js'), [
      'export function risky (a, b) {',
      '  if (a) { return 1 }',
      '  if (b) { return 2 }',
      '  return 3',
      '}'
    ].join('\n'))
    const report = await write(path.join(dir, 'coverage/coverage-final.json'), JSON.stringify({
      ...JSON.parse(istanbulReport(covered, [{ name: 'safe', line: 1, endLine: 3, statements: [1, 1] }])),
      ...JSON.parse(istanbulReport(risky, [{ name: 'risky', line: 1, endLine: 5, statements: [0, 0, 0, 0] }]))
    }))

    const metrics = await analyzeFiles({ packageRoot: dir, files: [covered, risky], coverageFile: report })

    assert.deepEqual(metrics.map((m) => m.name), ['risky', 'safe'])
    assert.deepEqual(metrics[0], {
      name: 'risky',
      shortName: 'risky',
      file: path.join('src', 'risky.js'),
      filePath: risky,
      complexity: 3,
      coveragePercent: 0,
      crapScore: 12
    })
    assert.equal(metrics[1].coveragePercent, 100)
    assert.equal(metrics[1].crapScore, 2)
  })
})

test('reports coverage and crap as null when no coverage report exists', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/sample.js'), 'export function run () { return 1 }')

    const metrics = await analyzeFiles({ packageRoot: dir, files: [file], coverageFile: path.join(dir, 'coverage/coverage-final.json') })

    assert.equal(metrics.length, 1)
    assert.equal(metrics[0].coveragePercent, null)
    assert.equal(metrics[0].crapScore, null)
  })
})

test('skips files that no longer exist', async () => {
  await withTempDir(async (dir) => {
    const metrics = await analyzeFiles({ packageRoot: dir, files: [path.join(dir, 'src/gone.js')], coverageFile: null })
    assert.deepEqual(metrics, [])
  })
})

test('reports a file relative to its package root', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'packages/app/src/deep/sample.js'), 'export function run () { return 1 }')

    const metrics = await analyzeFiles({ packageRoot: path.join(dir, 'packages/app'), files: [file], coverageFile: null })

    assert.equal(metrics[0].file, path.join('src', 'deep', 'sample.js'))
  })
})
