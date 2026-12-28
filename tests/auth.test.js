const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')

function clientContext(){
  const ctx=vm.createContext({location:{hostname:'preview.invalid'},window:{},sessionStorage:{},Response,URL})
  vm.runInContext(fs.readFileSync('marketplace-client.js','utf8'),ctx)
  return ctx
}
test('unconfigured preview never uses the supplied production backend',async()=>{
  const {marketplaceClient}=clientContext()
  const [url,key,opts]=marketplaceClient((...args)=>args,'https://live.invalid','live-key')
  assert.equal(url,'https://offline.invalid')
  assert.notEqual(key,'live-key')
  assert.deepEqual(await (await opts.global.fetch(url+'/rest/v1/accounts')).json(),[])
  assert.equal((await opts.global.fetch(url,{method:'POST'})).status,403)
})
test('verified staff claims are scoped and fail closed',async()=>{
  const {verifiedAdmin}=clientContext()
  const user={email_confirmed_at:'confirmed',user_metadata:{store_admin:true},app_metadata:{support_admin:true}}
  let elevated=false
  const client={auth:{getUser:async()=>({data:{user}})},rpc:async()=>({data:elevated})}
  assert.equal(await verifiedAdmin(client,'support_admin'),false)
  elevated=true
  assert.equal(await verifiedAdmin(client),false)
  assert.equal(await verifiedAdmin(client,'support_admin'),true)
  user.app_metadata.store_admin=true
  assert.equal(await verifiedAdmin(client),true)
  user.email_confirmed_at=null
  assert.equal(await verifiedAdmin(client),false)
  assert.equal(await verifiedAdmin({}),false)
})
test('customer login never queries legacy credentials or persists a user row',()=>{
  const html=fs.readFileSync('store-runtime.js','utf8')
  assert.doesNotMatch(html,/from\(['"]users|setItem\(['"]custom_current_user/)
  assert.ok(html.includes("data.redirectType==='recovery'"))
  assert.ok(html.includes('currentUser.id!==recoveryId'))
})
