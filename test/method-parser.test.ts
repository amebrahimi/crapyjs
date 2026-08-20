import test from 'node:test'
import assert from 'node:assert/strict'
import { parseMethods, type MethodDescriptor } from '../src/method-parser.js'

const namesOf = (methods: MethodDescriptor[]): string[] => methods.map((m) => m.name)
const complexityOf = (methods: MethodDescriptor[], name: string): number | undefined =>
  methods.find((m) => m.name === name)?.complexity

test('reports a function declaration with its line span and complexity', () => {
  const methods = parseMethods('src/sample.js', [
    'export function foo (a) {',
    '  if (a) {',
    '    return 1',
    '  }',
    '  return 2',
    '}'
  ].join('\n'))

  assert.deepEqual(methods, [{ name: 'foo', shortName: 'foo', startLine: 1, endLine: 6, complexity: 2, kind: 'function' }])
})

test('qualifies class methods and skips the constructor', () => {
  const methods = parseMethods('src/sample.js', [
    'class Sample {',
    '  constructor () { this.x = 1 }',
    '  run (a) { return a ? 1 : 2 }',
    '  get value () { return this.x }',
    '  static make () { return new Sample() }',
    '  async load () { for (const x of []) { await x } }',
    '}'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['Sample.run', 'Sample.value', 'Sample.make', 'Sample.load'])
  assert.deepEqual(methods.map((m) => m.complexity), [2, 1, 1, 2])
  assert.equal(methods.find((m) => m.name === 'Sample.value')?.kind, 'get')
  assert.equal(methods.find((m) => m.name === 'Sample.run')?.shortName, 'run')
})

test('names functions assigned to variables, fields and object properties', () => {
  const methods = parseMethods('src/sample.js', [
    'const add = (a, b) => a + b',
    'const helpers = {',
    '  double (n) { return n * 2 },',
    '  triple: function (n) { return n * 3 }',
    '}',
    'class Widget {',
    '  onClick = (event) => event && event.type',
    '}',
    'exports.handler = function () { try { return 1 } catch (e) { return 0 } }'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), [
    'add',
    'helpers.double',
    'helpers.triple',
    'Widget.onClick',
    'exports.handler'
  ])
  assert.equal(complexityOf(methods, 'Widget.onClick'), 2)
  assert.equal(complexityOf(methods, 'exports.handler'), 2)
})

test('names a class expression after the variable holding it', () => {
  const methods = parseMethods('src/sample.js', 'const Thing = class { run () { return 1 } }')
  assert.deepEqual(namesOf(methods), ['Thing.run'])
})

test('names an anonymous default export', () => {
  assert.deepEqual(namesOf(parseMethods('src/sample.js', 'export default function () { return 1 }')), ['default'])
})

test('folds anonymous callbacks into the enclosing function', () => {
  const methods = parseMethods('src/sample.js', 'function outer (items) { return items.map((x) => x && x.y) }')

  assert.deepEqual(namesOf(methods), ['outer'])
  assert.equal(methods[0].complexity, 2)
})

test('reports a nested named function separately and excludes it from its parent', () => {
  const methods = parseMethods('src/sample.js', [
    'function outer () {',
    '  function inner (a) { if (a) { return 1 } return 2 }',
    '  return inner',
    '}'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['outer', 'inner'])
  assert.deepEqual(methods.map((m) => m.complexity), [1, 2])
})

test('counts every branching construct once', () => {
  const source = [
    'function everything (a, b) {',
    '  if (a) { return 1 }',
    '  else if (b) { return 2 }',
    '  for (let i = 0; i < 3; i++) {}',
    '  for (const x in a) {}',
    '  for (const y of b) {}',
    '  while (a) { break }',
    '  do { break } while (b)',
    '  try { a() } catch (e) { b() }',
    '  return a ? b : a',
    '}'
  ].join('\n')

  assert.equal(parseMethods('src/sample.js', source)[0].complexity, 10)
})

test('counts case labels but not the default label', () => {
  const source = 'function pick (x) { switch (x) { case 1: return 1; case 2: return 2; default: return 3 } }'
  assert.equal(parseMethods('src/sample.js', source)[0].complexity, 3)
})

test('counts short circuiting operators including nullish coalescing', () => {
  const source = 'function f (a, b) { return (a && b) || (a ?? b) }'
  assert.equal(parseMethods('src/sample.js', source)[0].complexity, 4)
})

test('does not count plain binary operators', () => {
  assert.equal(parseMethods('src/sample.js', 'function f (a, b) { return a + b > 2 }')[0].complexity, 1)
})

test('parses typescript, including generics and type annotations', () => {
  const methods = parseMethods('src/sample.ts', [
    'export function pick<T> (items: T[], take: number): T | undefined {',
    '  return take > 0 ? items[0] : undefined',
    '}'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['pick'])
  assert.equal(methods[0].complexity, 2)
})

test('skips typescript declarations that have no body', () => {
  const methods = parseMethods('src/sample.ts', [
    'declare function ambient (): void',
    'export abstract class Base {',
    '  abstract mustImplement (): void',
    '  helper (): number { return 1 }',
    '}',
    'export interface Shape { area (): number }'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['Base.helper'])
})

test('parses jsx in both js and tsx files', () => {
  assert.deepEqual(namesOf(parseMethods('src/a.jsx', 'export const A = () => <div className="x">hi</div>')), ['A'])
  assert.deepEqual(namesOf(parseMethods('src/b.js', 'export const B = () => <div>hi</div>')), ['B'])
  assert.deepEqual(namesOf(parseMethods('src/c.tsx', 'export const C = (p: { n: number }) => <div>{p.n}</div>')), ['C'])
})

test('parses commonjs and modern syntax', () => {
  const methods = parseMethods('src/sample.cjs', [
    'module.exports.run = async function run (input) {',
    '  const value = input?.value ?? 0',
    '  return value',
    '}'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['module.exports.run'])
  assert.equal(methods[0].complexity, 2)
})

test('reports a private class method', () => {
  assert.deepEqual(namesOf(parseMethods('src/sample.js', 'class A { #secret () { return 1 } }')), ['A.#secret'])
})

test('names methods on an anonymous class', () => {
  assert.deepEqual(namesOf(parseMethods('src/sample.js', 'export default class { run () { return 1 } }')), ['default.run'])
})

test('returns nothing for a file without functions', () => {
  assert.deepEqual(parseMethods('src/sample.js', 'export const x = 1\n'), [])
})

test('reports the file path when the source cannot be parsed', () => {
  assert.throws(() => parseMethods('src/broken.js', 'function ( {'), /src\/broken\.js/)
})

test('rejects an unsupported extension', () => {
  assert.throws(() => parseMethods('src/style.css', 'body {}'), /Unsupported source file/)
})

test('does not name callbacks after the variable receiving the call result', () => {
  const methods = parseMethods('src/sample.js', [
    'const result = compute({',
    '  onDone (value) { return value }',
    '})'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['onDone'])
})

test('names object members declared under string and numeric keys', () => {
  const methods = parseMethods('src/sample.ts', [
    'const base = { shared () { return 1 } }',
    'export const handlers = {',
    '  ...base,',
    "  'kebab-case' (a: number) { return a ? 1 : 2 },",
    '  404: () => 0,',
    '  [dynamic]: () => 1',
    '}'
  ].join('\n'))

  assert.deepEqual(namesOf(methods), ['base.shared', 'handlers.kebab-case', 'handlers.404'])
  assert.equal(complexityOf(methods, 'handlers.kebab-case'), 2)
})
