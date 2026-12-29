const test=require('node:test')
const assert=require('node:assert/strict')
const {randomBytes,randomUUID}=require('node:crypto')
const {transport,dispatch,webhook,config}=require('../lib/transport')
const {render,messages}=require('../lib/email')
const {invite}=require('../scripts/invite-legacy.cjs')
const url='https://hbldnqkdsigpidachkps.supabase.co'
const env={VERCEL_ENV:'preview',SUPPORT_ENV:'preview',SUPABASE_URL:url,SUPPORT_SUPABASE_URL:url,
  SUPABASE_SERVICE_ROLE_KEY:'test',SITE_URL:'https://kezrblx-git-feature-resend-email-auth-businesskezuma-2312.vercel.app',
  EMAIL_FROM:'notify@example.invalid',ADMIN_EMAIL:'admin@example.invalid',EMAIL_REPLY_TO:'help@example.invalid',
  RESEND_API_KEY:'test',TEST_EMAIL:'test@example.invalid',RESEND_WEBHOOK_SECRET:'whsec_'+randomBytes(32).toString('base64')}
test('every template has text and HTML, no user contact, payment secrets or arbitrary content',()=>{
  for(const kind of Object.keys(messages)){
    const m=render(kind,{order:'ORD-123456',price:'₱99',status:'<script>',contact_info:'private'},env.SITE_URL)
    assert.match(m.html,/KEZRBLX Marketplace/)
    assert.ok(m.text.includes(env.SITE_URL))
    assert.doesNotMatch(JSON.stringify(m),/private|<script>/)
  }
  assert.throws(()=>render('order',{order:'<bad>'},env.SITE_URL))
})
test('preview cannot address production, unauthenticated workers cannot start',async()=>{
  assert.throws(()=>config({...env,SUPABASE_URL:'https://ytrtivbepvpjbgdtuqrt.supabase.co'}))
  assert.throws(()=>config({...env,SITE_URL:'https://kezrblx.xyz'}))
  assert.equal((await dispatch(new Request(env.SITE_URL),env)).status,401)
})
test('outbox uses stable retry key, test recipient, provider response and retry classification',async()=>{
  const id=randomUUID(),headers=[],settled=[]
  for(const status of [429,500,422,200]){
    const worker=transport(env,async(url,options)=>{
      const args=JSON.parse(options.body)
      if(args.op==='claim')return Response.json({kind:'order',id,lease:randomUUID(),recipient:'buyer@example.invalid',summary:{order:'ORD-123456'}})
      if(args.op==='settle'){settled.push(args.arg);return Response.json(true)}
      assert.equal(url,'https://api.resend.com/emails')
      assert.deepEqual(args.to,[env.TEST_EMAIL])
      assert.ok(!options.body.includes('buyer@'))
      headers.push(options.headers['Idempotency-Key'])
      return Response.json({id:'accepted-id'},{status})
    })
    await worker.processOne()
  }
  assert.equal(new Set(headers).size,1)
  assert.deepEqual(settled.map(x=>x.retry),[true,true,false,false])
  assert.equal(settled[3].provider,'accepted-id')
})
test('Svix rejects changed and stale payloads before storage, records signed events',async()=>{
  const {Webhook}=await import('svix')
  const hook=new Webhook(env.RESEND_WEBHOOK_SECRET)
  const body=JSON.stringify({type:'email.delivered',created_at:new Date().toISOString(),data:{email_id:'example'}})
  let count=0
  for(const [age,suffix,expected] of [[0,' ',401],[1000,'',401],[0,'',204]]){
    const now=new Date(Date.now()-age*1000),id='msg_example'
    const req=new Request(env.SITE_URL,{method:'POST',body:body+suffix,headers:{
      'svix-id':id,'svix-timestamp':String(Math.floor(now.getTime()/1000)),'svix-signature':hook.sign(id,now,body)}})
    const r=await webhook(req,env,async(url,opt)=>{
      count++
      assert.equal(JSON.parse(opt.body).arg.state,'delivered')
      return Response.json(true)
    })
    assert.equal(r.status,expected)
  }
  assert.equal(count,1)
})
test('legacy invite blocks unreviewed rows, unexpected fields and non-test mailboxes',async()=>{
  const valid={legacy_id:2,email:env.TEST_EMAIL,reviewed:true}
  for(const legacy_id of [[2],Number.MAX_SAFE_INTEGER+1,'9223372036854775808']){
    let sent=false
    await assert.rejects(invite([{...valid,legacy_id}],env,async()=>{sent=true;return Response.json({})}),/Check input/)
    assert.equal(sent,false)
  }
  for(const input of [{reviewed:false},{password:'forbidden'},{email:'other@example.invalid'}])
    await assert.rejects(invite([{...valid,...input}],env,()=>assert.fail()))
  assert.equal(await invite([valid],env,async()=>Response.json({})),1)
})
test('Vercel web handlers accept POST only',async()=>{
  for(const name of ['dispatch','webhook']){
    const handler=(await import('../api/email-'+name+'.mjs')).default
    assert.equal((await handler.fetch(new Request(env.SITE_URL))).status,405)
  }
})
test('Integration email requires its own Preview origin and sandbox',()=>{
  const integration={...env,VERCEL_GIT_COMMIT_REF:'feature/security-inventory-integration',
    SITE_URL:'https://kezrblx-git-feature-security-invento-2f4dd6-businesskezuma-2312.vercel.app'}
  assert.equal(config(integration).prod,false)
  assert.throws(()=>config({...integration,SITE_URL:env.SITE_URL}))
  assert.throws(()=>config({...integration,VERCEL_GIT_COMMIT_REF:'other'}))
  assert.throws(()=>config({...integration,SUPABASE_URL:'https://ytrtivbepvpjbgdtuqrt.supabase.co'}))
})
