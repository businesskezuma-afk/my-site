const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {config,handler}=require('../lib/inventory')
const token=randomUUID(),apikey='sb_publishable_test'
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/marketplace-inventory-ui-upgrade',INVENTORY_LAB_ACCESS:apikey+':'+token}
const headers={origin:'https://demo.invalid',host:'demo.invalid','x-inventory-preview':'1','content-type':'application/json',cookie:'__Host-kez_lab='+randomUUID()}
async function call(body,overrides={},request=()=>{throw Error('unexpected request')}){
 const res={setHeader(){},status(n){this.code=n;return this},json(data){this.data=data}}
 await handler(env,request)({method:'POST',headers:{...headers,...overrides},body},res)
 return res
}
test('inventory access is restricted to approved Preview branches and a publishable key',()=>{
 assert(config(env))
 assert(config({...env,VERCEL_GIT_COMMIT_REF:'feature/security-inventory-integration'}))
 assert(!config({...env,VERCEL_GIT_COMMIT_REF:'security/customer-auth-rls-migration'}))
 for(const other of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{INVENTORY_LAB_ACCESS:'sb_secret_fake:'+token}, {INVENTORY_LAB_ACCESS:''}])assert(!config({...env,...other}))
})
test('deny unsolicited writes, bad uploads and invalid quantities before storage',async()=>{
 const checkout={action:'checkout',item:'LAB-ITEM',request:randomUUID(),quantity:2}
 assert.equal((await call(checkout,{cookie:''})).code,403)
 assert.equal((await call(checkout,{origin:'https://other.invalid'})).code,403)
 assert.equal((await call({action:'upload',pass:randomUUID(),image:'bm90YW5pbWFnZQ=='})).code,400)
 for(const quantity of [0,-1,0.3,1000001,'2'])assert.equal((await call({...checkout,quantity})).code,400)
})
test('bind retries to the browser and never echo keys or private paths',async()=>{
 const ids=[]
 const request=async(url,opts)=>{
  const body=JSON.parse(opts.body)
  assert.equal(url,'https://hbldnqkdsigpidachkps.supabase.co/rest/v1/rpc/kez_lab_catalog')
  assert.equal(body.token,token)
  ids.push(body.rid_in)
  return Response.json({code:body.rid_in,token,path:'private',available:3})
 }
 const body={action:'checkout',item:'LAB-ITEM',request:randomUUID(),quantity:2}
 for(const hdr of [{},{},{cookie:'__Host-kez_lab='+randomUUID()}]){
  const r=await call(body,hdr,request)
  assert.equal(r.code,200)
  assert(!JSON.stringify(r.data).includes(token)&&!r.data.path)
 }
 assert.equal(ids[0],ids[1]);assert.notEqual(ids[1],ids[2])
})
