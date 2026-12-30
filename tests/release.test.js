const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const crypto = require('node:crypto')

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
