const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

test('security Preview blocks failing or missing tests and skips unrelated builds', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'preview-gate-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const gate = require.resolve('../lib/preview-authorization.cjs')
  assert.equal(require('../vercel.json').buildCommand, 'node lib/preview-authorization.cjs')
  const run = (env = 'preview', branch = 'security/customer-auth-rls-migration') => {
    const result = spawnSync(process.execPath, [gate], {
      cwd, encoding: 'utf8',
      env: { PATH: process.env.PATH, VERCEL_ENV: env, VERCEL_GIT_COMMIT_REF: branch }
    })
    assert.ifError(result.error)
    return result.status
  }
  assert.equal(run(), 1)
  mkdirSync(join(cwd, 'tests'))
  const suite = join(cwd, 'tests', 'support.test.js')
  writeFileSync(suite, "require('node:test')('fixture', () => { throw Error('expected failure') })")
  assert.equal(run(), 1)
  assert.equal(run('preview', 'development'), 0)
  assert.equal(run('production', 'main'), 0)
  writeFileSync(suite, "require('node:test')('fixture', () => {})")
  assert.equal(run(), 0)
  assert.equal(run('preview', ''), 1)
  assert.equal(run(''), 1)
})
