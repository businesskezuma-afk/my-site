// Operator-only. Reviewed JSON on stdin, no password, session, address or link output.
// [{ "legacy_id": 123, "email": "...", "full_name":"...", "reviewed":true }]
const fs=require('node:fs')
const {config}=require('../lib/transport')
async function invite(rows,env,request=fetch){
  const {prod,url,site}=config(env)
  if(prod && env.APPROVED_INVITATION_BATCH!=='yes')throw Error('Batch not approved')
  if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid batch')
  const seen=new Set()
  const ids=new Set()
  for(const row of rows){
    const id=row?.legacy_id
    if(!(typeof id==='string'||Number.isSafeInteger(id)) || !/^\d{1,19}$/.test(String(id)) ||
      BigInt(id)>9223372036854775807n || ids.has(BigInt(id)) ||
      row.reviewed!==true || typeof row.email!=='string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email) || (!prod && row.email!==env.TEST_EMAIL) ||
      seen.has(row.email.toLowerCase()) || Object.keys(row).some(k=>!['legacy_id','email','full_name','reviewed'].includes(k)))
      throw Error('Check input')
    seen.add(row.email.toLowerCase())
    ids.add(BigInt(id))
  }
  for(const row of rows){
    const key=env.SUPABASE_SERVICE_ROLE_KEY
    const r=await request(url+'/auth/v1/invite?redirect_to='+encodeURIComponent(site+'/'),{
      method:'POST',redirect:'error',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({email:row.email,data:{full_name:String(row.full_name||'').slice(0,80)}}),
      signal:AbortSignal.timeout(10000)})
    if(!r.ok)throw Error('Stop for review. Never overwrite an existing Auth user.')
  }
  return rows.length
}
module.exports={invite}
if(require.main===module)Promise.resolve().then(()=>invite(JSON.parse(fs.readFileSync(0,'utf8')),process.env))
  .then(n=>console.log('Invitations accepted:',n)).catch(()=>{console.error('Batch stopped. Reconcile Auth records before retry.');process.exitCode=1})
