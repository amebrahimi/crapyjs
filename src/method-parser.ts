import type * as t from '@babel/types'
import { parseSource } from './source-parser.js'
import { complexityOf } from './complexity-counter.js'
import {
  keyName, memberPath, isFunction, isNode, childrenOf,
  type BodiedNode, type MaybeBodiedNode
} from './ast.js'

/** One function found in a source file, with everything needed to score it. */
export interface MethodDescriptor {
  /** Qualified name, such as `CoverageRunner.generateCoverage`. */
  name: string
  /** The last segment of `name`, matched against coverage reports. */
  shortName: string
  startLine: number
  endLine: number
  complexity: number
  /** How the function was declared: `function`, `method`, `get` or `set`. */
  kind: string
}

/** A function that has been given a name, before its complexity is counted. */
interface FoundFunction {
  node: BodiedNode
  name: string
  kind: string
}

type Visitor = (node: t.Node, container: string | null, found: FoundFunction[]) => void
type NodeOfType<T extends t.Node['type']> = Extract<t.Node, { type: T }>

/**
 * Parses one source file into the concrete functions it declares.
 *
 * Constructors, bodiless declarations (TypeScript `declare`, `abstract` and
 * overload signatures) and anonymous callbacks are not reported. A callback's
 * branches count towards the function that contains it, so every branch in a
 * file belongs to exactly one reported function.
 *
 * @param filePath path used for the plugin choice and error messages
 * @param source file contents
 * @returns descriptors in source order
 */
export function parseMethods (filePath: string, source: string): MethodDescriptor[] {
  const ast = parseSource(filePath, source)
  const found: FoundFunction[] = []
  visit(ast.program, null, found)

  const reported = new Set<t.Node>(found.map((entry) => entry.node))
  return found.map((entry) => describe(entry, reported))
}

function describe (entry: FoundFunction, reported: ReadonlySet<t.Node>): MethodDescriptor {
  return {
    name: entry.name,
    shortName: shortName(entry.name),
    startLine: entry.node.loc?.start.line ?? 0,
    endLine: entry.node.loc?.end.line ?? 0,
    complexity: complexityOf(entry.node, reported),
    kind: entry.kind
  }
}

/**
 * Walks the tree, reporting every function that can be given a name and
 * qualifying it with the class or object that holds it.
 *
 * @param node current node
 * @param container name of the enclosing class or object literal
 * @param found accumulator of the functions reported so far
 */
function visit (node: t.Node | null | undefined, container: string | null, found: FoundFunction[]): void {
  if (!isNode(node) || (node as MaybeDeclared).declare === true) {
    return
  }
  const visitor = VISITORS.get(node.type)
  if (visitor === undefined) {
    visitChildren(node, container, found)
    return
  }
  visitor(node, container, found)
}

function visitFunctionDeclaration (node: t.FunctionDeclaration, _container: string | null, found: FoundFunction[]): void {
  report(found, node, node.id?.name ?? 'default', 'function')
  visitChildren(node, null, found)
}

function visitClass (node: t.ClassDeclaration | t.ClassExpression, container: string | null, found: FoundFunction[]): void {
  const className = node.id?.name ?? container ?? 'default'
  for (const member of node.body.body) {
    visitClassMember(member, className, found)
  }
  visit(node.superClass, null, found)
}

function visitClassMember (member: t.Node, className: string, found: FoundFunction[]): void {
  const declared = member as MaybeDeclared
  if (declared.declare === true || declared.abstract === true) {
    return
  }
  const visitor = CLASS_MEMBER_VISITORS.get(member.type)
  if (visitor === undefined) {
    visitChildren(member, null, found)
    return
  }
  visitor(member, className, found)
}

function visitClassMethod (member: t.ClassMethod | t.ClassPrivateMethod, className: string | null, found: FoundFunction[]): void {
  const key = keyName(member)
  if (key !== null && member.kind !== 'constructor') {
    report(found, member, qualify(className, key), member.kind ?? 'method')
  }
  visitChildren(member, null, found)
}

function visitClassProperty (member: t.ClassProperty | t.ClassPrivateProperty, className: string | null, found: FoundFunction[]): void {
  const key = keyName(member)
  if (key === null || !isFunction(member.value)) {
    visitChildren(member, null, found)
    return
  }
  report(found, member.value, qualify(className, key), 'method')
  visitChildren(member.value, null, found)
}

function visitObject (node: t.ObjectExpression, container: string | null, found: FoundFunction[]): void {
  for (const property of node.properties) {
    visitObjectProperty(property, container, found)
  }
}

function visitObjectProperty (
  property: t.ObjectMethod | t.ObjectProperty | t.SpreadElement,
  container: string | null,
  found: FoundFunction[]
): void {
  if (property.type === 'SpreadElement') {
    visitChildren(property, null, found)
    return
  }
  const key = keyName(property)
  if (key === null) {
    visitChildren(property, null, found)
    return
  }
  if (property.type === 'ObjectMethod') {
    report(found, property, qualify(container, key), property.kind ?? 'method')
    visitChildren(property, null, found)
    return
  }
  visitPropertyValue(property, qualify(container, key), found)
}

function visitPropertyValue (property: t.ObjectProperty, name: string, found: FoundFunction[]): void {
  if (isFunction(property.value)) {
    report(found, property.value, name, 'method')
    visitChildren(property.value, null, found)
    return
  }
  visitInitializer(property.value, name, found)
}

function visitVariableDeclarator (node: t.VariableDeclarator, _container: string | null, found: FoundFunction[]): void {
  const name = node.id.type === 'Identifier' ? node.id.name : null
  if (name === null) {
    visitChildren(node, null, found)
    return
  }
  visitBinding(node.init, name, found)
}

function visitAssignment (node: t.AssignmentExpression, _container: string | null, found: FoundFunction[]): void {
  const name = memberPath(node.left)
  if (name === null) {
    visitChildren(node, null, found)
    return
  }
  visitBinding(node.right, name, found)
}

function visitExportDefault (node: t.ExportDefaultDeclaration, _container: string | null, found: FoundFunction[]): void {
  visitBinding(node.declaration, 'default', found)
}

/** Reports `value` under `name` when it is a function, and names what it holds otherwise. */
function visitBinding (value: t.Node | null | undefined, name: string, found: FoundFunction[]): void {
  if (isFunction(value)) {
    report(found, value, name, 'function')
    visitChildren(value, null, found)
    return
  }
  visitInitializer(value, name, found)
}

/**
 * A name only names what it is directly bound to. `const a = { f () {} }`
 * yields `a.f`, while an object buried in a call argument keeps plain names.
 */
function visitInitializer (node: t.Node | null | undefined, name: string, found: FoundFunction[]): void {
  visit(node, NAMEABLE_TYPES.has(node?.type ?? '') ? name : null, found)
}

function visitChildren (node: t.Node, container: string | null, found: FoundFunction[]): void {
  for (const child of childrenOf(node)) {
    visit(child, container, found)
  }
}

function report (found: FoundFunction[], node: MaybeBodiedNode, name: string, kind: string): void {
  if (node.body === null || node.body === undefined) {
    return
  }
  found.push({ node: node as BodiedNode, name, kind })
}

function qualify (container: string | null, name: string): string {
  return container ? `${container}.${name}` : name
}

function shortName (name: string): string {
  const separator = name.lastIndexOf('.')
  return separator < 0 ? name : name.slice(separator + 1)
}

/** `declare` and `abstract` members exist in TypeScript only and have no body to score. */
interface MaybeDeclared {
  declare?: boolean
  abstract?: boolean | null
}

const NAMEABLE_TYPES = new Set(['ObjectExpression', 'ClassExpression', 'ClassDeclaration'])

/**
 * Registers a visitor for one node type. Dispatch is keyed by `node.type`, so a
 * visitor only ever sees the type it is registered under; the map cannot carry
 * that guarantee, so registration is where the node type is erased.
 */
function on<T extends t.Node['type']> (
  type: T,
  visitor: (node: NodeOfType<T>, container: string | null, found: FoundFunction[]) => void
): [string, Visitor] {
  return [type, visitor as Visitor]
}

const VISITORS = new Map<string, Visitor>([
  on('FunctionDeclaration', visitFunctionDeclaration),
  on('ClassDeclaration', visitClass),
  on('ClassExpression', visitClass),
  on('ObjectExpression', visitObject),
  on('VariableDeclarator', visitVariableDeclarator),
  on('AssignmentExpression', visitAssignment),
  on('ExportDefaultDeclaration', visitExportDefault)
])

const CLASS_MEMBER_VISITORS = new Map<string, Visitor>([
  on('ClassMethod', visitClassMethod),
  on('ClassPrivateMethod', visitClassMethod),
  on('ClassProperty', visitClassProperty),
  on('ClassPrivateProperty', visitClassProperty)
])
