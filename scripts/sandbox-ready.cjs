const {createClient}=require('@supabase/supabase-js')
const {Client}=require('pg')
const fs=require('fs'),assert=require('assert/strict'),path=require('path')
const ref=process.argv[2]
assert(/^[a-z]{20}$/.test(ref)&&!['ytrtivbepvpjbgdtuqrt','zkeavlmeoiezymgbcfvx'].includes(ref))
assert(ref==='hbldnqkdsigpidachkps'||ref===process.env.KEZ_DISPOSABLE_REF)
assert(process.env.PGUSER.endsWith('.'+ref)&&process.env.PGDATABASE==='postgres'&&/^[\w-]+\.pooler\.supabase\.com$/.test(process.env.PGHOST))
const db=new Client({ssl:{ca:fs.readFileSync(process.env.PGSSLROOTCERT,'utf8'),rejectUnauthorized:true}})
const keys=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
const api=createClient('https://'+ref+'.supabase.co',keys.find(k=>k.name==='anon').api_key,{auth:{persistSession:false}})
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let warnings=0,hits=0
db.on('notice',m=>{if(m.severity==='WARNING')warnings++})
async function run(){
 await db.connect()
 try{
 await db.query("set role postgres;set lock_timeout='3s';set statement_timeout='7s'")
 const q=async sql=>(await db.query(sql)).rows
 const seed=fs.readFileSync(path.join(__dirname,'../supabase/sandbox/recover-controls.sql'),'utf8')
 const controls=async()=> (await q('select public.kez_controls() as config'))[0].config
 const before=await controls()
 assert(Number.isSafeInteger(before?.revision))
 await q("begin;set local kez.sandbox_restore='on'")
 await q(seed);assert.deepEqual(await controls(),before)
 await q('create temp table controls (like activity_private.controls including identity including defaults including constraints) on commit drop')
 const fixture=seed.replaceAll('activity_private.controls','pg_temp.controls').replaceAll('public.kez_controls()',"(select jsonb_build_object('revision',revision) from pg_temp.controls)")
 await q(fixture);await q(fixture)
 assert.deepEqual(await q('select contact,minutes from pg_temp.controls'),[{contact:'sandbox.test',minutes:15}])
 await q('rollback')
 console.log('Stored settings preserved')
 const {watchStock}=await import('../app/services/stock-stream.mjs')
 let online=false,connections=0,failures=0
 const connected=async n=>{
   for(let i=0;i<180;i++){
     if(online&&connections>=n)return
     await wait(250)
   }
   throw Error('Stock subscription unavailable. Keep workers stopped.')
 }
 const stop=watchStock(api,()=>hits++,ready=>{
   online=ready
   if(ready)connections++
   else failures++
 })
 try{
 await connected(1)
 if(process.env.KEZ_TEST_REJOIN==='1'){
   const initial=connections
   await api.getChannels()[0].unsubscribe()
   await connected(initial+1)
   assert.equal(api.getChannels().length,1)
   console.log('Automatic reconnect PASS',connections,failures)
 }
 let ready=false
 for(let n=0;n<12;n++){
  try{
   await q("begin;select realtime.send('{}'::jsonb,'refresh','dr-probe-'||gen_random_uuid()::text,false)")
   const rows=await q("select 1 from realtime.messages where topic=current_setting('realtime.topic',true) and topic like 'dr-probe-%' and event='refresh' limit 1")
   ready=rows.length===1
  }finally{await q('rollback')}
  if(ready)break
  await wait(3000)
 }
 assert(ready,'Realtime partition unavailable. Keep workers stopped.')
 assert(online)
 const generation=connections
 hits=0
 const prior=warnings
 await q("begin; create temp table moves (like stock_private.moves) on commit drop; create trigger activity_stock after insert on moves for each row execute function activity_private.emit_event()")
 await q("insert into pg_temp.moves(id,product,kind,units,before_total,after_total,before_held,after_held,actor,at_time) values(1,'dr-'||gen_random_uuid()::text,'reserve',1,12,12,0,1,'sandbox',now())")
 assert.equal(warnings,prior)
 await q('commit')
 for(let i=0;i<60&&!hits;i++)await wait(250)
 await wait(800)
 assert(online&&connections===generation,'Connection changed during probe')
 assert.equal(hits,1)
 console.log('Stock trigger delivery PASS, refreshes',hits,'trigger warnings',warnings-prior)
 }finally{await stop()}
 }finally{await db.query('rollback').catch(()=>{});await db.end();await api.removeAllChannels();api.realtime.disconnect()}
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e.code,e.message.slice(0,120));process.exit(1)})
