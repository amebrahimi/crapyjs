import type * as t from '@babel/types'
import { childrenOf, isNode, type BodiedNode } from './ast.js'

const BRANCHING_TYPES = new Set([
  'IfStatement',
  'ConditionalExpression',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'CatchClause'
])
const SHORT_CIRCUIT_OPERATORS = new Set(['&&', '||', '??'])

/**
 * Cyclomatic complexity of one function body: one, plus one for every point
 * where control can take a second path. Nested functions that are reported in
 * their own right are skipped so that no branch is counted twice.
 *
 * @param node the function node
 * @param reported function nodes reported separately
 * @returns complexity, at least 1
 */
export function complexityOf (node: BodiedNode, reported: ReadonlySet<t.Node>): number {
  let complexity = 1
  const pending: unknown[] = [node.body]

  while (pending.length > 0) {
    const current = pending.pop()
    if (!isNode(current) || reported.has(current)) {
      continue
    }
    complexity += branchWeight(current)
    pending.push(...childrenOf(current))
  }
  return complexity
}

function branchWeight (node: t.Node): number {
  if (BRANCHING_TYPES.has(node.type)) {
    return 1
  }
  if (node.type === 'SwitchCase') {
    return node.test ? 1 : 0
  }
  if (node.type === 'LogicalExpression') {
    return SHORT_CIRCUIT_OPERATORS.has(node.operator) ? 1 : 0
  }
  return 0
}
