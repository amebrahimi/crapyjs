import test from 'node:test'
import assert from 'node:assert/strict'
import * as crapyjs from '../src/index.js'

test('exposes the documented public surface', () => {
  for (const name of [
    'analyzeProject',
    'analyzeFiles',
    'lookupCoverage',
    'calculateCrap',
    'DEFAULT_THRESHOLD',
    'parseMethods',
    'parseCoverage',
    'coveragePercent',
    'findSourceFilesUnderSrc',
    'findSourceFilesUnder',
    'isSourceFile',
    'changedSourceFiles',
    'changedSourceFilesUnderSrc',
    'packageRootFor',
    'groupByPackageRoot',
    'CoverageRunner',
    'DEFAULT_COVERAGE_COMMAND',
    'processCommandExecutor',
    'formatReport',
    'parseSource',
    'SOURCE_EXTENSIONS',
    'byCrapDescending',
    'isUnscored',
    'parseArguments',
    'CliMode',
    'CliApplication',
    'UsageError',
    'run',
    'usage',
    'maxCrap',
    'thresholdExceeded',
    'EXIT_SUCCESS',
    'EXIT_USAGE_ERROR',
    'EXIT_THRESHOLD_EXCEEDED'
  ]) {
    assert.ok(name in crapyjs, `missing export: ${name}`)
  }
})

test('exports the exit codes the CLI documents', () => {
  assert.equal(crapyjs.EXIT_SUCCESS, 0)
  assert.equal(crapyjs.EXIT_USAGE_ERROR, 1)
  assert.equal(crapyjs.EXIT_THRESHOLD_EXCEEDED, 2)
})
