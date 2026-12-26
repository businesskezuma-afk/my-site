'use strict'
const e=process.env
const {createHash}=require('node:crypto')
async function run(){
  if(e.VERCEL_ENV!=='preview'||e.VERCEL_GIT_COMMIT_REF!=='feature/resend-email-auth'||
     e.VERCEL_GIT_REPO_OWNER!=='businesskezuma-afk'||e.VERCEL_GIT_REPO_SLUG!=='my-site'||
     !e.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Preview mail check 8f8e84-e1')||
     Date.now()>Date.parse('2026-12-26T16:15:00Z'))return
  const mail=require('./lib/transport')
  if(mail.config(e).prod||!e.CRON_SECRET||e.EMAIL_FROM!=='onboarding@resend.dev'||
     createHash('sha256').update(e.TEST_EMAIL||'').digest('hex')!=='d594c60dcd562086d105ad78f4746358b38b45e98f96cad7045d3fcfaa41394a')throw Error()
  let claims=0
  async function bounded(url,init){
    const body=JSON.parse(init.body)
    if(url===e.SUPABASE_URL+'/rest/v1/rpc/kez_transport'){
      if(body.op==='claim'&&claims>=3)return Response.json(null)
      const r=await fetch(url,init)
      if(body.op==='claim'&&r.ok){
        const job=await r.clone().json()
        if(job&&(!['welcome','order','processing'].includes(job.kind)||job.summary?.test!=='sandbox-8f8e84-e1'||job.recipient!==e.TEST_EMAIL))throw Error()
        if(job)claims++
      }
      return r
    }
    if(url!=='https://api.resend.com/emails'||body.to.length!==1||body.to[0]!==e.TEST_EMAIL)throw Error()
    body.subject='[SANDBOX TEST] '+body.subject
    const r=await fetch(url,{...init,body:JSON.stringify(body)})
    console.log('Sandbox Resend status',r.status)
    return r
  }
  const req=new Request(e.SITE_URL+'/api/email-dispatch',{method:'POST',headers:{Authorization:'Bearer '+e.CRON_SECRET}})
  const result=await mail.dispatch(req,e,bounded)
  console.log('Sandbox worker',result.status,claims)
}
run().catch(()=>{console.error('Sandbox check stopped');process.exitCode=1})
