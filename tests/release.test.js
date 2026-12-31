const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const crypto = require('node:crypto')

test('release safeguards are pinned separately from the 15 migration steps', () => {
  const pins = {
    'provider-check': 'ac5e70d176ed6cbf3738e067e722dd07dac6e85e156454f3e62760874b8353f5',
    bootstrap: '2cf7ee58945e9983e2ab27b47fa543210d69b385d2b2fb08899ba4dca8bba6d6',
    isolate: '6cc6e5df61b1db52bbf719fc1bfe73e85f65fce6da1a5d53cbad7dc15c0d0c2c'
  }
  for (const [name, digest] of Object.entries(pins)) {
    const sql = fs.readFileSync('supabase/release/'+name+'.sql','utf8').replaceAll('\r\n','\n')
    assert.equal(crypto.createHash('sha256').update(sql).digest('hex'), digest)
  }
  const checklist = fs.readFileSync('RELEASE_PHASE1.md','utf8')
  assert.match(checklist, /^\| 15 \| Private recovery/m)
  assert.match(checklist, /one inactive minute job each/)
})

test('ordered release SQL matches the reviewed LF-normalized manifest', () => {
  const dir = 'supabase/migrations/'
  const files = fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort()
  const read = file => fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')
  const actual = files.map(name => {
    const path = dir + name
    return crypto.createHash('sha256').update(read(path)).digest('hex') + '  ' + path
  })
  assert.equal(actual.join('\n')+'\n', read('docs-phase1.sha256'))
})
