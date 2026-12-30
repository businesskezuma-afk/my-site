const test=require('node:test')
const assert=require('node:assert/strict')
const download=require('../lib/private-download.cjs')
const object=require('node:crypto').randomUUID()

test('a private download rechecks ownership and never allows cached responses',async()=>{
  const request=new Request('https://localhost/api/private-file',{headers:{Authorization:'Bearer fixture'}})
  let reads=0
  const admin={
    auth:{getUser:async()=>({data:{user:{id:'owner'}}})},
    storage:{from:()=>({download:async()=>{reads++;return {data:new Blob(['private'])}}})}
  }
  for(const [values,status] of [[[null],404],[[object,null],404],[[object,object],200]]){
    const result=await download(request,'id',admin,'private',async(id,user)=>{
      assert.equal(user,'owner')
      return values.shift()
    })
    assert.equal(result.status,status)
    assert.match(result.headers.get('Cache-Control'),/no-store/)
    assert.equal(await result.text(),status===200?'private':'')
  }
  assert.equal(reads,2)
  assert.equal((await download(new Request(request.url),'id',admin)).status,401)
})
