const fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r','').trim()
const modules=['lib/email.js','lib/transport.js'].map(p=>read(p).split('\n').filter(l=>!l.includes('require(')&&!l.startsWith('module.exports')).join('\n')).join('\n')
process.stdout.write(read('supabase/sandbox/edge.mjs').replace('// INSERT_MODULES',()=>modules))
