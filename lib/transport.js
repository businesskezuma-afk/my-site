'use strict'
const {timingSafeEqual}=require('node:crypto')
const {render}=require('./email')
const mailbox=s=>typeof s==='string' && s.length<=254 && /^[^\s,;<>@]+@[^\s,;<>@]+\.[a-z]{2,}$/i.test(s)
function config(env){
  const prod=env.VERCEL_ENV==='production'
  const url=env.SUPABASE_URL,site=env.SITE_URL
  if(!['preview','production'].includes(env.VERCEL_ENV)||env.VERCEL_ENV!==env.SUPPORT_ENV ||
    !env.SUPABASE_SERVICE_ROLE_KEY || !url || url!==env.SUPPORT_SUPABASE_URL ||
    url!==(prod?'https://ytrtivbepvpjbgdtuqrt.supabase.co':'https://hbldnqkdsigpidachkps.supabase.co') ||
    (prod?!['https://kezrblx.xyz','https://www.kezrblx.xyz','https://kezrblx.vercel.app'].includes(site):
      site!==(env.VERCEL_GIT_COMMIT_REF==='feature/security-inventory-integration'
        ?'https://kezrblx-git-feature-security-invento-2f4dd6-businesskezuma-2312.vercel.app'
        :'https://kezrblx-git-feature-resend-email-auth-businesskezuma-2312.vercel.app')))
    throw Error('Invalid environment')
  return {prod,url,site}
}
function transport(env=process.env,request=fetch){
  const {prod,url,site}=config(env)
  const key=env.SUPABASE_SERVICE_ROLE_KEY
  async function rpc(op,arg={}){
    const response=await request(url+'/rest/v1/rpc/kez_transport',{method:'POST',redirect:'error',
      headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({op,arg}),signal:AbortSignal.timeout(5000)})
    if(!response.ok)throw Error('Mail storage unavailable')
    return response.json()
  }
  async function processOne(){
    if(!env.RESEND_API_KEY || ![env.EMAIL_FROM,env.EMAIL_REPLY_TO,env.ADMIN_EMAIL].every(mailbox) ||
        (!prod&&!mailbox(env.TEST_EMAIL)))throw Error('Missing sender configuration')
    const job=await rpc('claim')
    if(!job)return false
    if(job.skip)return true
    const {id,lease}=job
    const target=job.kind==='admin_order'?env.ADMIN_EMAIL:job.recipient
    const to=prod?target:env.TEST_EMAIL
    let provider=null,retry=false
    if(mailbox(to)){
      let payload
      try{payload={from:'KEZRBLX Marketplace <'+env.EMAIL_FROM+'>',to:[to],reply_to:env.EMAIL_REPLY_TO,
        ...render(job.kind,job.summary,site)}}catch{
        await rpc('settle',{id,lease,provider:null,retry:false})
        return true
      }
      try{
        const r=await request('https://api.resend.com/emails',{method:'POST',redirect:'error',
          headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'kez/'+id},
          body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)})
        if(r.ok){
          const result=await r.json()
          if(typeof result.id==='string' && result.id.length>0)provider=result.id
          else retry=true
        }else retry=r.status===429||r.status>=500
      }catch{retry=true}
    }
    await rpc('settle',{id,lease,provider,retry})
    return true
  }
  return {rpc,processOne}
}
async function dispatch(req,env=process.env,request=fetch){
  const secret=env.CRON_SECRET
  const token=Buffer.from(req.headers.get('authorization')||'')
  const expected=Buffer.from('Bearer '+secret)
  if(!secret||secret.length<32||token.length!==expected.length||!timingSafeEqual(token,expected))return new Response(null,{status:401})
  try{
    const {processOne}=transport(env,request)
    for(let count=0;count<4;count++){
      if(!await processOne())break
      await new Promise(resolve=>setTimeout(resolve,550))
    }
    return new Response(null,{status:204})
  }catch{return new Response(null,{status:503})}
}
async function webhook(req,env=process.env,request=fetch){
  const headers=Object.fromEntries(['svix-id','svix-timestamp','svix-signature'].map(k=>[k,req.headers.get(k)]))
  if(!env.RESEND_WEBHOOK_SECRET||!headers['svix-id'])return new Response(null,{status:401})
  let event
  try{
    let length=0
    const chunks=[]
    for await(const chunk of req.body){
      length+=chunk.length
      if(length>65536)return new Response(null,{status:413})
      chunks.push(chunk)
    }
    const raw=Buffer.concat(chunks)
    const {Webhook}=await import('svix')
    new Webhook(env.RESEND_WEBHOOK_SECRET).verify(raw,headers)
    event=JSON.parse(raw.toString('utf8'))
    if(!event || typeof event.type!=='string')throw Error('Invalid event')
  }catch{return new Response(null,{status:401})}
  const state=({'email.sent':'sent','email.delivered':'delivered','email.delivery_delayed':'delayed',
    'email.failed':'failed','email.bounced':'bounced','email.complained':'complained','email.suppressed':'suppressed'})[event.type]
  if(typeof state!=='string')return new Response(null,{status:204})
  if(!event.data?.email_id||!Number.isFinite(Date.parse(event.created_at)))return new Response(null,{status:400})
  try{
    const matched=await transport(env,request).rpc('event',{event:headers['svix-id'],provider:event.data.email_id,state,time:event.created_at})
    // A webhook can beat the API response. Allow the provider to retry briefly.
    if(!matched && Date.now()-Date.parse(event.created_at)<120000)return new Response(null,{status:503})
    return new Response(null,{status:204})
  }catch{return new Response(null,{status:503})}
}
module.exports={config,transport,dispatch,webhook}
