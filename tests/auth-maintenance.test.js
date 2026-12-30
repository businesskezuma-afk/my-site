const test=require('node:test')
const assert=require('node:assert/strict')
const {createAuthGate}=require('../app/services/auth-gate.mjs')
const endpoint='https://mock.invalid/auth/v1/user'
const open=()=>Response.json({inventoryPreview:false})
const closed=()=>new Response(null,{status:503,headers:{'X-KEZ-Maintenance':'1'}})
test('freeze prevents writes, including after release until a fresh page',async()=>{
  let active=true,writes=0
  const send=async url=>url==='/api/browser-config'?(active?closed():open()):(++writes,Response.json({}))
  const gate=createAuthGate(send,()=>{})
  for(const method of ['PUT','POST','DELETE']){
    assert.equal((await gate.fetch(endpoint,{method})).status,409)
    active=false
  }
  assert.equal(writes,0)
  await createAuthGate(send,()=>{}).fetch(endpoint,{method:'PUT'})
  assert.equal(writes,1)
})
test('maintenance during write only repeats status read',async()=>{
  let checks=0,writes=0,notice
  const gate=createAuthGate(async url=>url==='/api/browser-config'?(checks++?closed():open()):(++writes,new Response(null,{status:500})),value=>notice=value)
  assert.equal((await gate.fetch(endpoint,{method:'PUT'})).status,409)
  assert.deepEqual([notice,writes,checks],['paused',1,2])
})
test('offline preflight fails closed and ambiguous failures are never replayed',async()=>{
  for(const online of [false,true]){
    let sent=0,note
    const g=createAuthGate(async url=>{
      if(url==='/api/browser-config'&&online)return open()
      if(url===endpoint)sent++
      throw Error('offline')
    },v=>note=v)
    assert.equal((await g.fetch(endpoint,{method:'POST'})).status,409)
    assert.deepEqual([sent,note],online?[1,'uncertain']:[0,'unavailable'])
  }
})
test('preserves normal credential errors and non-Auth requests',async()=>{
  const g=createAuthGate(async url=>url==='/api/browser-config'?open():new Response(null,{status:401}),assert.fail)
  for(const url of [endpoint,'https://mock.invalid/rest/v1/orders'])
    assert.equal((await g.fetch(url,{method:'POST'})).status,401)
})
