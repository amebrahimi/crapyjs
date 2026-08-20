import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { packageRootFor, groupByPackageRoot } from '../src/package-root.js'
import { withTempDir, write } from './helpers/fixtures.js'

test('uses the nearest ancestor package.json as the package root', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'package.json'), '{}')
    await write(path.join(dir, 'packages/app/package.json'), '{}')
    const file = await write(path.join(dir, 'packages/app/src/index.js'), '')

    assert.equal(await packageRootFor(dir, file), path.join(dir, 'packages/app'))
  })
})

test('falls back to the workspace root when no nearer package.json exists', async () => {
  await withTempDir(async (dir) => {
    const file = await write(path.join(dir, 'src/index.js'), '')
    assert.equal(await packageRootFor(dir, file), path.resolve(dir))
  })
})

test('never walks above the workspace root', async () => {
  await withTempDir(async (dir) => {
    const workspace = path.join(dir, 'workspace')
    await write(path.join(dir, 'package.json'), '{}')
    const file = await write(path.join(workspace, 'src/index.js'), '')

    assert.equal(await packageRootFor(workspace, file), path.resolve(workspace))
  })
})

test('resolves a directory argument against itself', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'packages/app/package.json'), '{}')
    const app = path.join(dir, 'packages/app')

    assert.equal(await packageRootFor(dir, app), app)
  })
})

test('groups files by package root while preserving encounter order', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'package.json'), '{}')
    await write(path.join(dir, 'packages/a/package.json'), '{}')
    const rootFile = await write(path.join(dir, 'src/root.js'), '')
    const aOne = await write(path.join(dir, 'packages/a/src/one.js'), '')
    const aTwo = await write(path.join(dir, 'packages/a/src/two.js'), '')

    const grouped = await groupByPackageRoot(dir, [aOne, rootFile, aTwo])

    assert.deepEqual([...grouped.keys()], [path.join(dir, 'packages/a'), path.resolve(dir)])
    assert.deepEqual(grouped.get(path.join(dir, 'packages/a')), [aOne, aTwo])
    assert.deepEqual(grouped.get(path.resolve(dir)), [rootFile])
  })
})
