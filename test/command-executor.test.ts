import test from 'node:test'
import assert from 'node:assert/strict'
import { processCommandExecutor } from '../src/command-executor.js'
import { withTempDir } from './helpers/fixtures.js'

test('returns the exit code of the spawned process', async () => {
  await withTempDir(async (dir) => {
    assert.equal(await processCommandExecutor.run([process.execPath, '-e', 'process.exit(0)'], dir), 0)
    assert.equal(await processCommandExecutor.run([process.execPath, '-e', 'process.exit(7)'], dir), 7)
  })
})

test('runs the command in the given directory', async () => {
  await withTempDir(async (dir) => {
    const script = 'process.exit(process.cwd() === process.argv[1] ? 0 : 1)'
    assert.equal(await processCommandExecutor.run([process.execPath, '-e', script, dir], dir), 0)
  })
})

test('fails with a helpful message when the command does not exist', async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(() => processCommandExecutor.run(['crapyjs-no-such-command'], dir), /crapyjs-no-such-command/)
  })
})
