import test from 'node:test'
import assert from 'node:assert/strict'
import { formatReport } from '../src/report-formatter.js'

const scored = { name: 'foo', file: 'src/sample.js', complexity: 3, coveragePercent: 85, crapScore: 4.5 }
const unknown = { name: 'bar', file: 'src/sample.js', complexity: 2, coveragePercent: null, crapScore: null }

test('formats a report with scores and N/A values', () => {
  const report = formatReport([scored, unknown])
  const lines = report.split('\n')

  assert.equal(lines[0], 'CRAP Report')
  assert.equal(lines[1], '===========')
  assert.equal(lines[2], 'Function'.padEnd(30) + ' ' + 'File'.padEnd(40) + ' ' + 'CC'.padStart(4) + ' ' + 'Cov%'.padStart(7) + ' ' + 'CRAP'.padStart(8))
  assert.equal(lines[3], '-'.repeat(lines[2].length))
  assert.equal(lines[4], 'foo'.padEnd(30) + ' ' + 'src/sample.js'.padEnd(40) + ' ' + '3'.padStart(4) + ' ' + '85.0%'.padStart(7) + ' ' + '4.5'.padStart(8))
  assert.equal(lines[5], 'bar'.padEnd(30) + ' ' + 'src/sample.js'.padEnd(40) + ' ' + '2'.padStart(4) + ' ' + 'N/A'.padStart(7) + ' ' + 'N/A'.padStart(8))
  assert.equal(lines[6], '')
  assert.equal(lines.length, 7)
})

test('sorts scored entries ahead of N/A entries and higher scores first', () => {
  const low = { name: 'low', file: 'src/sample.js', complexity: 2, coveragePercent: 100, crapScore: 2 }
  const high = { name: 'high', file: 'src/sample.js', complexity: 5, coveragePercent: 10, crapScore: 9 }

  const report = formatReport([low, unknown, high])

  assert.ok(report.indexOf('high') < report.indexOf('low'))
  assert.ok(report.indexOf('low') < report.indexOf('bar'))
})

test('does not mutate the caller list', () => {
  const entries = [scored, unknown]
  formatReport(entries)
  assert.deepEqual(entries, [scored, unknown])
})

test('renders only the header for an empty result set', () => {
  const lines = formatReport([]).split('\n')
  assert.equal(lines.length, 5)
  assert.equal(lines[4], '')
})

test('truncates names that overflow their column', () => {
  const long = { name: 'x'.repeat(40), file: 'y'.repeat(60), complexity: 1, coveragePercent: 100, crapScore: 1 }
  const row = formatReport([long]).split('\n')[4]

  assert.ok(row.startsWith('x'.repeat(27) + '...'))
  assert.ok(row.includes('...' + 'y'.repeat(37)))
})
