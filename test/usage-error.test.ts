import test from 'node:test'
import assert from 'node:assert/strict'
import { UsageError } from '../src/usage-error.js'

test('carries a name and message', () => {
  const error = new UsageError('bad usage')
  assert.equal(error.name, 'UsageError')
  assert.equal(error.message, 'bad usage')
  assert.ok(error instanceof Error)
})
