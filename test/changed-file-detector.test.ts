import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { changedSourceFiles, changedSourceFilesUnderSrc, isCandidateLine, renameTarget, statusPath } from '../src/changed-file-detector.js'
import { withTempDir, write, initRepo, commitAll } from './helpers/fixtures.js'

test('finds modified and untracked source files, sorted by path', async () => {
  await withTempDir(async (dir) => {
    await initRepo(dir)
    const tracked = await write(path.join(dir, 'src/tracked.js'), 'export const x = 1\n')
    await commitAll(dir)

    await write(tracked, 'export const x = 2\n')
    await write(path.join(dir, 'src/new-file.ts'), 'export const y = 1\n')
    await write(path.join(dir, 'README.md'), 'ignore me\n')

    assert.deepEqual(await changedSourceFiles(dir), [
      path.join(dir, 'src/new-file.ts'),
      path.join(dir, 'src/tracked.js')
    ])
  })
})

test('reports git failure output', async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(() => changedSourceFiles(dir), /not a git repository/)
  })
})

test('filters changed files to the src tree only', async () => {
  await withTempDir(async (dir) => {
    await initRepo(dir)
    const tracked = await write(path.join(dir, 'src/tracked.js'), 'export const x = 1\n')
    await commitAll(dir)

    await write(tracked, 'export const x = 2\n')
    await write(path.join(dir, 'test/tracked.test.js'), 'test\n')

    assert.deepEqual(await changedSourceFilesUnderSrc(dir), [path.join(dir, 'src/tracked.js')])
  })
})

test('sees a renamed file at its new path', async () => {
  await withTempDir(async (dir) => {
    await initRepo(dir)
    await write(path.join(dir, 'src/old.js'), 'export const x = 1\n')
    await commitAll(dir)
    const { git } = await import('./helpers/fixtures.js')
    await git(dir, 'mv', 'src/old.js', 'src/new.js')

    assert.deepEqual(await changedSourceFiles(dir), [path.join(dir, 'src/new.js')])
  })
})

test('handles paths that git quotes because of spaces', async () => {
  await withTempDir(async (dir) => {
    await initRepo(dir)
    await write(path.join(dir, 'src/two words.js'), 'export const x = 1\n')

    assert.deepEqual(await changedSourceFiles(dir), [path.join(dir, 'src/two words.js')])
  })
})

test('a candidate line needs a status field and a path', () => {
  assert.equal(isCandidateLine(null), false)
  assert.equal(isCandidateLine(''), false)
  assert.equal(isCandidateLine('abc'), false)
  assert.equal(isCandidateLine('abcd'), true)
})

test('a rename keeps the replacement side', () => {
  assert.equal(renameTarget('src/old.js -> src/new.js'), 'src/new.js')
  assert.equal(renameTarget(' -> new.js'), 'new.js')
  assert.equal(renameTarget('plain.js'), 'plain.js')
})

test('unquotes a quoted status path', () => {
  assert.equal(statusPath('"src/two words.js"'), 'src/two words.js')
  assert.equal(statusPath('"src/tab\\ttab.js"'), 'src/tab\ttab.js')
  assert.equal(statusPath('src/plain.js'), 'src/plain.js')
})

test('lists the source files inside a brand new directory', async () => {
  await withTempDir(async (dir) => {
    await initRepo(dir)
    await write(path.join(dir, 'README.md'), 'seed\n')
    await commitAll(dir)
    await write(path.join(dir, 'src/fresh/one.js'), 'export const one = 1\n')
    await write(path.join(dir, 'src/fresh/two.ts'), 'export const two = 2\n')

    assert.deepEqual(await changedSourceFilesUnderSrc(dir), [
      path.join(dir, 'src/fresh/one.js'),
      path.join(dir, 'src/fresh/two.ts')
    ])
  })
})

test('decodes octal escapes and control characters in quoted paths', () => {
  assert.equal(statusPath('"src/caf\\303\\251.ts"'), 'src/café.ts')
  assert.equal(statusPath('"src/a\\tb.ts"'), 'src/a\tb.ts')
  assert.equal(statusPath('"src/a\\\\b.ts"'), 'src/a\\b.ts')
})
