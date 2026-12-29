import {Webhook} from 'npm:svix@2.11.2'
import {timingSafeEqual,createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
// INSERT_MODULES
const url='https://hbldnqkdsigpidachkps.supabase.co'
const site='https://kezrblx-git-feature-security-invento-2f4dd6-businesskezuma-2312.vercel.app'
const get=(name)=>Deno.env.get(name)||''
const reply=(status)=>new Response(null,{status})
Deno.serve(async req=>{
  if(req.method!=='POST'||get('SUPABASE_URL')!==url)return reply(403)
  const key=get('SUPABASE_SERVICE_ROLE_KEY'),to=get('KEZ_TEST_INBOX')
  const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/security-inventory-integration',SUPPORT_ENV:'preview',SITE_URL:site,SUPABASE_URL:url,SUPPORT_SUPABASE_URL:url,
    SUPABASE_SERVICE_ROLE_KEY:key,TEST_EMAIL:to,ADMIN_EMAIL:to,EMAIL_REPLY_TO:to,EMAIL_FROM:'onboarding@resend.dev',
    RESEND_API_KEY:get('KEZ_SEND_KEY'),RESEND_WEBHOOK_SECRET:get('KEZ_HOOK_KEY')}
  const path=new URL(req.url).pathname
  if(path.endsWith('/events'))return webhook(req,env)
  const candidate=req.headers.get('authorization')?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1]
  if(!path.endsWith('/tick')||!candidate)return reply(401)
  if(createHash('sha256').update(to).digest('hex')!=='d594c60dcd562086d105ad78f4746358b38b45e98f96cad7045d3fcfaa41394a')return reply(503)
  const ok=await fetch(url+'/rest/v1/rpc/kez_timer_valid',{method:'POST',redirect:'error',
    headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({candidate})})
  if(!ok.ok||await ok.json()!==true)return reply(403)
  return dispatch(req,{...env,CRON_SECRET:candidate},(target,opts)=>{
    if(target==='https://api.resend.com/emails'){
      const body=JSON.parse(opts.body)
      if(body.to.length!==1||body.to[0]!==to)throw Error('Sandbox recipient required')
      body.subject='[INTEGRATION PREVIEW] '+body.subject
      opts.body=JSON.stringify(body)
    }
    return fetch(target,opts)
  })
})
