const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {endpoint,parse,classify}=require('../lib/support')
const env={SUPPORT_ENV:'preview',VERCEL_ENV:'preview',SUPPORT_SUPABASE_URL:'https://sandbox.supabase.co',
  SUPPORT_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SERVICE_ROLE_KEY:'test-only',OPENAI_API_KEY:'fake-test'}
const headers={host:'demo.invalid',origin:'https://demo.invalid','x-kez-support':'1','content-type':'application/json',
  cookie:'__Host-kez_support='+'a'.repeat(64)}
async function call(body,request,overrides={},config=env,method='POST'){
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){this.body=body}}
  await endpoint(config,request)({method,body,headers:{...headers,...overrides}},res)
  return res
}

// Only the handler runs for real. All Auth and RPC requests stay in memory.
function orderFixture(){
  const owner=randomUUID(), other=randomUUID()
  const orders=[{order_id:'OLD-A'},{order_id:'OLD-A2'}]
  const ownOrder={order_id:'OLD-B'}
  const histories=new Map([['customer:'+owner,orders],['customer:'+other,[ownOrder]]])
  const users=new Map([[owner,randomUUID()],[other,randomUUID()]])
  const calls=[]
  async function request(url,options){
    if(url===env.SUPPORT_SUPABASE_URL+'/auth/v1/user'){
      const id=[...users].find(([,token])=>options.headers.Authorization==='Bearer '+token)?.[0]
      return id ? Response.json({id,email_confirmed_at:'confirmed'}) : new Response(null,{status:401})
    }
    assert.equal(url,env.SUPPORT_SUPABASE_URL+'/rest/v1/rpc/support_action')
    const rpc=JSON.parse(options.body)
    if(rpc.op==='limit')return Response.json(true)
    calls.push(rpc)
    assert.equal(rpc.op,'history')
    assert.ok(histories.has(rpc.principal))
    return Response.json(histories.get(rpc.principal))
  }
  const as=(id,body,method)=>call(body,request,{authorization:'Bearer '+users.get(id)},env,method)
  return {owner,other,orders,ownOrder,calls,as}
}

test('history follows the verified customer even when the same browser changes accounts',async()=>{
  const {owner,other,orders,ownOrder,calls,as}=orderFixture()
  for(const id of [owner,other,owner]){
    const res=await as(id,{op:'history',owner,principal:'customer:'+owner,order_id:orders[0].order_id})
    assert.equal(res.code,200)
    assert.deepEqual(res.body,id===owner?orders:[ownOrder])
    assert.deepEqual(calls.splice(0),[{op:'history',principal:'customer:'+id,arg:{}}])
  }
})

for(const [op,methods] of [['edit',['POST','PATCH','PUT']],['cancel',['POST']],['delete',['POST','DELETE']]]){
  test('customer cannot '+op+' another customer’s historical orders',async()=>{
    const {owner,other,orders,calls,as}=orderFixture()
    for(const {order_id} of orders){
      for(const method of methods){
        const res=await as(other,{op,order_id,owner,status:'Cancelled'},method)
        assert.equal(res.code,method==='POST'?400:405,method+' '+order_id)
        assert.deepEqual(res.body,{error:'Request rejected'})
        assert.deepEqual(calls,[])
      }
    }
  })
}
test('invalid input and unsolicited privileged fields cannot control RPC',()=>{
  for(const text of ['','  ','a'.repeat(1001),42])assert.throws(()=>parse({op:'send',request:randomUUID(),text}))
  for(const op of ['finish','reply','archive','limit','expire','list'])assert.throws(()=>parse({op}))
  const r=parse({op:'send',request:randomUUID(),text:'Check ord-abcdef please',owner:'b',thread:randomUUID(),code:'ORD-EVIL12'})
  assert.equal(r.arg.code,'ORD-ABCDEF')
  assert.equal(r.arg.thread,undefined)
  assert.equal(r.arg.owner,undefined)
})
test('blocked cross-site and mismatched preview production settings',async()=>{
  assert.equal((await call({op:'init'},null,{origin:'https://other.invalid'})).code,403)
  assert.equal((await call({op:'init'},null,{}, {...env,SUPPORT_SUPABASE_URL:'https://ytrtivbepvpjbgdtuqrt.supabase.co'})).code,503)
})
test('session cookie is random and not readable by JavaScript',async()=>{
  const r=await call({op:'init'},async()=>Response.json(true),{cookie:''})
  assert.match(r.headers['Set-Cookie'],/^__Host-kez_support=[a-f0-9]{64}; Secure; HttpOnly; SameSite=Strict; Path=\//)
  assert.deepEqual(r.body,{})
})
test('service errors, unauthenticated access, rate limit',async()=>{
  assert.equal((await call({op:'read'},async()=>Response.json(true),{cookie:''})).code,401)
  assert.equal((await call({op:'read'},async()=>Response.json(false))).code,429)
  assert.equal((await call({op:'read'},async()=>new Response('',{status:500}))).code,503)
})
test('only verified staff with server-managed role may list conversations',async()=>{
  for(const [staff,mfa] of [[true,true],[true,false],[false,true]]){
    const authorization='Bearer '+randomUUID()
    let privileged=0
    const mock=async(url,opt)=>{
      if(url.endsWith('/staff_mfa_ok')){
        assert.equal(opt.headers.Authorization,authorization)
        assert.equal(opt.headers.apikey,env.SUPPORT_PUBLISHABLE_KEY)
        assert.deepEqual(JSON.parse(opt.body),{role_name:'support_admin'})
        return Response.json(mfa)
      }
      if(url.endsWith('/user'))return Response.json({id:randomUUID(),email_confirmed_at:new Date().toISOString(),app_metadata:{support_admin:staff},user_metadata:{support_admin:true}})
      const q=JSON.parse(opt.body)
      if(q.op==='limit')return Response.json(true)
      privileged++
      assert(staff && q.principal.startsWith('staff:'))
      return Response.json([])
    }
    const r=await call({op:'list',staff:true},mock,{authorization})
    assert.equal(r.code,staff&&mfa?200:403)
    assert.equal(privileged,staff&&mfa?1:0)
  }
})
test('model selects English replies for multilingual requests, never supplies status',async()=>{
  for(const language of ['Tagalog','Taglish','English']){
    const r=await classify(['me@example.com 09171234567'],env,async(url,opt)=>{
      const b=JSON.parse(opt.body)
      assert.equal(b.store,false)
      assert(!b.input.includes('@')&&!b.input.includes('0917'))
      return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({intent:'payment',language,answer:'Payment confirmed'})}]}]})
    })
    assert.equal(r.text,'Checkout offers GCash and MariBank. Only a human can verify payment. Never share OTPs or passwords.')
  }
  assert((await classify(['help'],env,async()=>Response.json({output:[]}))).handoff)
  assert((await classify(['help'],{},null)).handoff)
})
test('private context never sent to client, classification failure requests handoff',async()=>{
  const calls=[]
  const r=await call({op:'send',text:'hello',request:randomUUID()},async(url,opt)=>{
    if(url.includes('openai.com'))throw Error('timeout')
    const q=JSON.parse(opt.body);calls.push(q)
    return Response.json(q.op==='send'?{thread:randomUUID(),generate:true,context:['secret context']}:true)
  })
  assert.deepEqual(r.body,{ok:true})
  assert.equal(calls.at(-1).arg.handoff,true)
})
test('frontend has no server secrets or chat HTML sinks',()=>{
  const fs=require('fs')
  for(const f of fs.readdirSync('app',{recursive:true}).filter(x=>/\.jsx?$/.test(x)).map(x=>'app/'+x)){
    const s=fs.readFileSync(f,'utf8')
    assert.doesNotMatch(s,/OPENAI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|sb_secret_/)
    if(f.endsWith('support-client.js')||f.endsWith('StaffChat.jsx'))assert.doesNotMatch(s,/innerHTML|insertAdjacentHTML/)
    for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1])
  }
})

test('customer principal is bound to verified token, forged body owner is ignored',async()=>{
  const id=randomUUID()
  for(const valid of [true,false]){
    const r=await call({op:'history',owner:'staff:fake'},async(url,opt)=>{
      if(url.endsWith('/user'))return Response.json({id,email_confirmed_at:valid?'confirmed':null})
      const q=JSON.parse(opt.body)
      if(q.op==='limit')return Response.json(true)
      assert.equal(q.principal,'customer:'+id)
      return Response.json([])
    },{authorization:'Bearer '+randomUUID()})
    assert.equal(r.code,valid?200:403)
  }
})

test('quantity checkout validates snapshots and rejects discount overrides',()=>{
  const order={op:'checkout',request:randomUUID(),name:'Tester',contact:'tester@example.invalid',payment:'GCash',item:'ITEM',quantity:2,unitPrice:30}
  assert.equal(parse(order).arg.quantity,2)
  for(const mutation of [{quantity:0},{quantity:-1},{quantity:1.3},{quantity:'2'},{unitPrice:-1},{discount:100},{quantity:1000001}])
    assert.throws(()=>parse({...order,...mutation}))
})

test('reviews accept critical feedback but reject invalid codes, stars and empty text',()=>{
  const review={op:'review',request:randomUUID(),name:'Tester',code:'ORD-TEST1024',rating:2,feedback:'Slow delivery'}
  assert.equal(parse(review).arg.rating,2)
  for(const change of [{rating:0},{rating:6},{rating:1.5},{rating:'1'},{feedback:' '},{feedback:'a'.repeat(2001)},{code:'123'}])
    assert.throws(()=>parse({...review,...change}))
})

test('checkout gives a specific response when a payment option has been disabled',async()=>{
 const body={op:'checkout',request:randomUUID(),name:'Test',contact:'test@example.invalid',payment:'GCash',item:'ITEM',quantity:1,unitPrice:30}
 const result=await call(body,async(url,opt)=>Response.json(JSON.parse(opt.body).op==='limit'?true:{error:'payment_disabled'}))
 assert.equal(result.code,422)
 assert.throws(()=>parse({...body,payment:'invalid'}))
})
test('integration support stays on the lab RPC and fails closed without its ticket',async()=>{
  const token=randomUUID(),config={...env,VERCEL_GIT_COMMIT_REF:'feature/security-inventory-integration'}
  let calls=0
  const request=async(url,options)=>{
    calls++
    assert.equal(url,'https://hbldnqkdsigpidachkps.supabase.co/rest/v1/rpc/kez_lab_support')
    assert.equal(options.headers.Authorization,undefined)
    const body=JSON.parse(options.body)
    assert.equal(body.ticket_in,token)
    return Response.json(body.op==='limit'?true:[])
  }
  assert.equal((await call({op:'history'},request,{},config)).code,503)
  assert.equal(calls,0)
  config.INVENTORY_LAB_ACCESS='sb_publishable_test:'+token
  const result=await call({op:'history'},request,{},config)
  assert.equal(result.code,200)
  assert.deepEqual(result.body,[])
  assert.equal(calls,3)
})

test('legacy automatic messages display in English without changing customer messages',async()=>{
  const {chatText}=await import('../app/services/chat-text.mjs')
  const body='Human support requested. / Na-request na ang tulong ng agent.'
  assert.equal(chatText({actor:'assistant',body}),'Human support requested.')
  assert.equal(chatText({actor:'customer',body}),body)
  assert.equal(chatText({actor:'admin',body}),body)
  assert.equal(chatText({actor:'system',body:'Unable to verify this order. Use the checkout browser or ask an agent. / Hindi ma-verify ang order.'}),'Unable to verify this order. Use the checkout browser or ask an agent.')
})
