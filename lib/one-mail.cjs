const {createHash, randomBytes}=require('node:crypto')
const mail=require('./transport')
async function run(e,send){
  if(e.VERCEL_ENV!=='preview'||e.VERCEL_GIT_COMMIT_REF!=='feature/security-inventory-integration'||
    e.VERCEL_GIT_REPO_OWNER!=='businesskezuma-afk'||e.VERCEL_GIT_REPO_SLUG!=='my-site'||
    !e.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Integration delivery check 854080b')||
    Date.now()>Date.parse('2026-12-29T14:35:00Z'))return
  if(createHash('sha256').update(e.TEST_EMAIL||'').digest('hex')!=='d594c60dcd562086d105ad78f4746358b38b45e98f96cad7045d3fcfaa41394a')throw Error()
  const env={...e,SUPABASE_URL:e.SUPPORT_SUPABASE_URL, SITE_URL:'https://'+e.VERCEL_BRANCH_URL,
    EMAIL_FROM:'noreply@send.kezrblx.xyz',ADMIN_EMAIL:e.TEST_EMAIL,EMAIL_REPLY_TO:e.TEST_EMAIL,
    CRON_SECRET:randomBytes(32).toString('hex'),SUPABASE_SERVICE_ROLE_KEY:'fixture-only'}
  if(mail.config(env).prod)throw Error()
  let used=false,accepted=false
  async function fixture(url,init){
    const b=JSON.parse(init.body)
    if(url===env.SUPABASE_URL+'/rest/v1/rpc/kez_transport'){
      if(b.op==='claim'&&!used){
        used=true
        return Response.json({id:'integration-854080b-20261229',kind:'welcome',recipient:e.TEST_EMAIL,summary:{}})
      }
      if(b.op==='settle')accepted=!!b.arg.provider
      return Response.json(null)
    }
    if(url!=='https://api.resend.com/emails'||b.to.length!==1||b.to[0]!==e.TEST_EMAIL)throw Error()
    const payload={from:b.from,to:b.to,subject:'[Integration 854080b] KEZRBLX delivery test',text:'This is a delivery test from KEZRBLX Integration Preview. No action is needed.'}
    const r=await send(url,{...init,body:JSON.stringify(payload)})
    console.log('Resend HTTP',r.status)
    return r
  }
  const result=await mail.dispatch(new Request(env.SITE_URL+'/api/email-dispatch',{method:'POST',headers:{authorization:'Bearer '+env.CRON_SECRET}}),env,fixture)
  if(!accepted||result.status!==204)throw Error()
  console.log('Integration dispatcher accepted one fixture')
}
module.exports=run
if(require.main===module)run(process.env,fetch).catch(()=>{console.error('Preview mail check stopped');process.exitCode=1})
