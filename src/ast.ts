import type * as t from '@babel/types'

/** A node whose body holds the statements of one reported function. */
export type BodiedNode = t.Node & { body: t.Node }

/** A node that may or may not have a body, such as a TypeScript overload signature. */
export type MaybeBodiedNode = t.Node & { body?: t.Node | null }

/** The shape of any class or object member that is declared under a key. */
export interface KeyedMember {
  computed?: boolean | null
  key?: t.Node | null
}

const FUNCTION_TYPES = new Set(['FunctionExpression', 'ArrowFunctionExpression'])
const NON_TRAVERSED_KEYS = new Set([
  'loc', 'start', 'end', 'range', 'extra', 'errors', 'tokens', 'comments',
  'leadingComments', 'trailingComments', 'innerComments'
])

/** True for anything that looks like a Babel AST node. */
export function isNode (value: unknown): value is t.Node {
  return value !== null && typeof value === 'object' && typeof (value as t.Node).type === 'string'
}

/** True for the function expressions that take their name from what holds them. */
export function isFunction (node: unknown): node is t.FunctionExpression | t.ArrowFunctionExpression {
  return isNode(node) && FUNCTION_TYPES.has(node.type)
}

/** Child nodes of `node`, skipping position and comment bookkeeping. */
export function * childrenOf (node: t.Node): Generator<t.Node> {
  for (const [key, value] of Object.entries(node as unknown as Record<string, unknown>)) {
    if (NON_TRAVERSED_KEYS.has(key) || value === null || typeof value !== 'object') {
      continue
    }
    if (Array.isArray(value)) {
      yield * (value as unknown[]).filter(isNode)
      continue
    }
    if (isNode(value)) {
      yield value
    }
  }
}

/** The property name a class or object member is declared under, or null when computed. */
export function keyName (node: KeyedMember): string | null {
  if (node.computed === true) {
    return null
  }
  const key = node.key
  switch (key?.type) {
    case 'Identifier':
      return key.name
    case 'PrivateName':
      return `#${key.id.name}`
    case 'StringLiteral':
      return key.value
    case 'NumericLiteral':
      return String(key.value)
    default:
      return null
  }
}

/** Dotted source text of a member expression, or null when it is computed. */
export function memberPath (node: t.Node | null | undefined): string | null {
  if (node?.type === 'Identifier') {
    return node.name
  }
  if (node?.type === 'ThisExpression') {
    return 'this'
  }
  if (node?.type === 'MemberExpression') {
    return memberExpressionPath(node)
  }
  return null
}

function memberExpressionPath (node: t.MemberExpression): string | null {
  if (node.computed || node.property.type !== 'Identifier') {
    return null
  }
  const object = memberPath(node.object)
  return object === null ? null : `${object}.${node.property.name}`
}
