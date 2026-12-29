const fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r','').trim()
// The Deno entry point already imports the pinned npm:svix package.
const modules=['lib/email.js','lib/transport.js'].map(p=>read(p).split('\n').filter(l=>!l.includes('require(')&&!l.startsWith('module.exports')&&l.trim()!=="const {Webhook}=await import('svix')").join('\n')).join('\n')
process.stdout.write(read('supabase/sandbox/edge.mjs').replace('// INSERT_MODULES',()=>modules))
