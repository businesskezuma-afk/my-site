const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync } = require('node:fs')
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
  writeFileSync(join(cwd, 'fixture.css'), 'fixture')
  writeFileSync(join(cwd, 'legacy.js'), 'fixture')
  writeFileSync(join(cwd, '.env'), 'fixture')
  assert.equal(run(), 1)
  assert.equal(run('preview', 'feature/security-inventory-integration'), 1)
  mkdirSync(join(cwd, 'tests'))
  const suite = join(cwd, 'tests', 'support.test.js')
  writeFileSync(suite, "require('node:test')('fixture', () => { throw Error('expected failure') })")
  assert.equal(run(), 1)
  assert.equal(existsSync(join(cwd, 'public')), false)
  writeFileSync(suite, "require('node:test')('fixture', () => {})")
  assert.equal(run(), 0)
  assert.deepEqual(readdirSync(join(cwd, 'public')), ['fixture.css'])
  writeFileSync(suite, "throw Error('should not run')")
  assert.equal(run('preview', 'development'), 0)
  assert.equal(run('production', 'main'), 1)
  const suites = ['support','inventory','auth','email','release','private-file','stock-stream']
  const allowlist = require('node:fs').readFileSync(join(__dirname,'../.vercelignore'),'utf8').split(/\r?\n/)
  for (const name of suites) assert.ok(allowlist.includes('!tests/'+name+'.test.js'), name)
  for (const name of suites) writeFileSync(join(cwd,'tests',name+'.test.js'),"require('node:test')('pass',()=>{})")
  assert.equal(run('production','main'), 0)
  assert.equal(run('production',''), 1)
  assert.equal(run('production','development'), 1)
  assert.equal(run('preview','feature/security-inventory-integration'), 0)
  const privateSuite = join(cwd,'tests','private-file.test.js')
  rmSync(privateSuite)
  assert.equal(run('preview','feature/security-inventory-integration'), 1)
  assert.equal(run('production','main'), 1)
  writeFileSync(privateSuite,"require('node:test')('pass',()=>{})")
  for (const name of suites) {
    const file = join(cwd,'tests',name+'.test.js')
    writeFileSync(file,"throw Error('expected failure')")
    assert.equal(run('production','main'), 1, name)
    if (name === 'private-file') assert.equal(run('preview','feature/security-inventory-integration'), 1)
    writeFileSync(file,"require('node:test')('pass',()=>{})")
  }
  assert.equal(run('preview', ''), 1)
  assert.equal(run(''), 1)
})
