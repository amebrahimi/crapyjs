import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateCrap } from '../src/crap-score.js'

test('returns the complexity when fully covered', () => {
  assert.equal(calculateCrap(5, 100), 5)
})

test('returns cc squared plus cc when uncovered', () => {
  assert.equal(calculateCrap(5, 0), 30)
})

test('computes partial coverage', () => {
  assert.ok(Math.abs((calculateCrap(8, 45) as number) - 18.648) < 0.01)
})

test('returns null for unknown coverage', () => {
  assert.equal(calculateCrap(3, null), null)
  assert.equal(calculateCrap(3, undefined), null)
})

test('treats a complexity of one and full coverage as the best possible score', () => {
  assert.equal(calculateCrap(1, 100), 1)
})
