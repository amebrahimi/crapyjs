import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { parseCoverage, coveragePercent } from '../src/istanbul-coverage-parser.js'
import { withTempDir, write, istanbulReport } from './helpers/fixtures.js'

test('computes a percentage from covered and missed statements', () => {
  assert.equal(coveragePercent({ missed: 0, covered: 4 }), 100)
  assert.equal(coveragePercent({ missed: 3, covered: 1 }), 25)
  assert.equal(coveragePercent({ missed: 0, covered: 0 }), 0)
})

test('keys each function by file, name and declaration line', async () => {
  await withTempDir(async (dir) => {
    const source = path.join(dir, 'src/sample.js')
    const report = await write(path.join(dir, 'coverage/coverage-final.json'), istanbulReport(source, [
      { name: 'covered', line: 3, endLine: 6, statements: [1, 2, 1] },
      { name: 'partly', line: 10, endLine: 14, statements: [1, 0, 0, 0] }
    ]))

    const coverage = await parseCoverage(report)

    assert.deepEqual([...coverage.keys()].sort(), [`${source}#covered:3`, `${source}#partly:10`])
    assert.equal(coveragePercent(coverage.get(`${source}#covered:3`)), 100)
    assert.equal(coveragePercent(coverage.get(`${source}#partly:10`)), 25)
  })
})

test('falls back to the function hit count when a body has no statements', async () => {
  await withTempDir(async (dir) => {
    const source = path.join(dir, 'src/empty.js')
    const report = await write(path.join(dir, 'coverage/coverage-final.json'), istanbulReport(source, [
      { name: 'called', line: 1, statements: [], hits: 2 },
      { name: 'never', line: 5, statements: [], hits: 0 }
    ]))

    const coverage = await parseCoverage(report)

    assert.equal(coveragePercent(coverage.get(`${source}#called:1`)), 100)
    assert.equal(coveragePercent(coverage.get(`${source}#never:5`)), 0)
  })
})

test('ignores statements that belong to a nested function only once', async () => {
  await withTempDir(async (dir) => {
    const source = path.join(dir, 'src/sample.js')
    const body = {
      path: source,
      statementMap: {
        0: { start: { line: 2 }, end: { line: 2 } },
        1: { start: { line: 20 }, end: { line: 20 } }
      },
      s: { 0: 1, 1: 0 },
      fnMap: { 0: { name: 'outer', decl: { start: { line: 1 } }, loc: { start: { line: 1 }, end: { line: 3 } } } },
      f: { 0: 1 }
    }
    const report = await write(path.join(dir, 'coverage/coverage-final.json'), JSON.stringify({ [source]: body }))

    const coverage = await parseCoverage(report)

    assert.equal(coveragePercent(coverage.get(`${source}#outer:1`)), 100)
  })
})

test('returns an empty map for a missing or unset report path', async () => {
  await withTempDir(async (dir) => {
    assert.equal((await parseCoverage(path.join(dir, 'nope.json'))).size, 0)
    assert.equal((await parseCoverage(null)).size, 0)
  })
})

test('fails loudly on an unreadable report', async () => {
  await withTempDir(async (dir) => {
    const report = await write(path.join(dir, 'coverage/coverage-final.json'), 'not json')
    await assert.rejects(() => parseCoverage(report), /Unable to parse coverage JSON/)
  })
})

test('uses the entry path when it differs from the report key', async () => {
  await withTempDir(async (dir) => {
    const real = path.join(dir, 'src/sample.js')
    const report = await write(path.join(dir, 'coverage/coverage-final.json'), JSON.stringify({
      'relative/key.js': {
        path: real,
        statementMap: { 0: { start: { line: 1 } } },
        s: { 0: 1 },
        fnMap: { 0: { name: 'run', decl: { start: { line: 1 } }, loc: { start: { line: 1 }, end: { line: 2 } } } },
        f: { 0: 1 }
      }
    }))

    assert.ok((await parseCoverage(report)).has(`${real}#run:1`))
  })
})
