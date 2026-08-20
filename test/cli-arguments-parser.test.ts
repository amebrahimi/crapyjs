import test from 'node:test'
import assert from 'node:assert/strict'
import { parseArguments, CliMode } from '../src/cli-arguments-parser.js'
import { UsageError } from '../src/usage-error.js'
import { DEFAULT_THRESHOLD } from '../src/crap-score.js'

test('no args means all source files under src', () => {
  const args = parseArguments([])
  assert.equal(args.mode, CliMode.ALL_SRC)
  assert.deepEqual(args.fileArgs, [])
  assert.equal(args.threshold, DEFAULT_THRESHOLD)
  assert.equal(args.runCoverage, true)
})

test('the changed flag means changed source files', () => {
  assert.equal(parseArguments(['--changed']).mode, CliMode.CHANGED_SRC)
})

test('file names mean explicit files', () => {
  const args = parseArguments(['src/a.js', 'src/b.ts'])
  assert.equal(args.mode, CliMode.EXPLICIT_FILES)
  assert.deepEqual(args.fileArgs, ['src/a.js', 'src/b.ts'])
})

test('unknown flags are ignored when collecting explicit files', () => {
  const args = parseArguments(['src/a.js', '--bogus', 'src/b.js'])
  assert.equal(args.mode, CliMode.EXPLICIT_FILES)
  assert.deepEqual(args.fileArgs, ['src/a.js', 'src/b.js'])
})

test('help wins over every other mode', () => {
  assert.equal(parseArguments(['--help']).mode, CliMode.HELP)
  assert.equal(parseArguments(['src/a.js', '--help']).mode, CliMode.HELP)
  assert.equal(parseArguments(['-h']).mode, CliMode.HELP)
})

test('changed cannot be combined with file arguments', () => {
  assert.throws(() => parseArguments(['--changed', 'src/a.js']), UsageError)
})

test('reads a threshold in both attached and detached form', () => {
  assert.equal(parseArguments(['--threshold=12.5']).threshold, 12.5)
  assert.equal(parseArguments(['--threshold', '30']).threshold, 30)
})

test('rejects a threshold that is not a non-negative number', () => {
  assert.throws(() => parseArguments(['--threshold=abc']), UsageError)
  assert.throws(() => parseArguments(['--threshold=-1']), UsageError)
  assert.throws(() => parseArguments(['--threshold']), UsageError)
})

test('a detached threshold value is not mistaken for a file argument', () => {
  const args = parseArguments(['--threshold', '30', 'src/a.js'])
  assert.equal(args.threshold, 30)
  assert.deepEqual(args.fileArgs, ['src/a.js'])
})

test('no-coverage skips the coverage run', () => {
  assert.equal(parseArguments(['--no-coverage']).runCoverage, false)
})

test('a coverage command overrides the default one', () => {
  assert.deepEqual(parseArguments(['--coverage-command=npm run cov']).coverageCommand, ['npm', 'run', 'cov'])
  assert.equal(parseArguments([]).coverageCommand, null)
})

test('rejects an empty coverage command', () => {
  assert.throws(() => parseArguments(['--coverage-command=  ']), UsageError)
})

test('a coverage file overrides the default report location', () => {
  assert.equal(parseArguments(['--coverage-file=out/cov.json']).coverageFile, 'out/cov.json')
  assert.equal(parseArguments([]).coverageFile, null)
})

test('rejects flags that need a value but get none', () => {
  assert.throws(() => parseArguments(['--coverage-file']), UsageError)
  assert.throws(() => parseArguments(['--coverage-command']), UsageError)
})
