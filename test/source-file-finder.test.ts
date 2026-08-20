import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { findSourceFilesUnderSrc, findSourceFilesUnder, isSourceFile } from '../src/source-file-finder.js'
import { withTempDir, write } from './helpers/fixtures.js'

test('recognises source extensions', () => {
  for (const file of ['a.js', 'a.mjs', 'a.cjs', 'a.jsx', 'a.ts', 'a.tsx', 'a.mts', 'a.cts']) {
    assert.equal(isSourceFile(file), true, file)
  }
  for (const file of ['a.json', 'a.md', 'a.d.ts', 'a.snap', 'README', 'a.js.map']) {
    assert.equal(isSourceFile(file), false, file)
  }
})

test('finds every source file under src, sorted by path', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/b.js'), '')
    await write(path.join(dir, 'src/a/deep.ts'), '')
    await write(path.join(dir, 'src/notes.md'), '')
    await write(path.join(dir, 'outside.js'), '')

    const found = await findSourceFilesUnderSrc(dir)

    assert.deepEqual(found, [path.join(dir, 'src/a/deep.ts'), path.join(dir, 'src/b.js')])
  })
})

test('skips node_modules and hidden directories', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'src/keep.js'), '')
    await write(path.join(dir, 'src/node_modules/dep/index.js'), '')
    await write(path.join(dir, 'src/.cache/gen.js'), '')

    assert.deepEqual(await findSourceFilesUnderSrc(dir), [path.join(dir, 'src/keep.js')])
  })
})

test('returns nothing when src is missing', async () => {
  await withTempDir(async (dir) => {
    assert.deepEqual(await findSourceFilesUnderSrc(dir), [])
  })
})

test('findSourceFilesUnder walks an arbitrary directory', async () => {
  await withTempDir(async (dir) => {
    await write(path.join(dir, 'lib/a.js'), '')
    await write(path.join(dir, 'lib/nested/b.js'), '')

    const found = await findSourceFilesUnder(path.join(dir, 'lib'))

    assert.deepEqual(found, [path.join(dir, 'lib/a.js'), path.join(dir, 'lib/nested/b.js')])
  })
})
