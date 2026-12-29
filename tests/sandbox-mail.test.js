const test=require('node:test')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const crypto=require('node:crypto')

test('sandbox timer validates its token, links to Integration and reuses the delivery key',async()=>{
  const source=execFileSync(process.execPath,['scripts/build-sandbox.cjs'],{encoding:'utf8'})
  assert.doesNotMatch(source,/import\('svix'\)/)
  const site='https://kezrblx-git-feature-security-invento-2f4dd6-businesskezuma-2312.vercel.app'
  const url='https://hbldnqkdsigpidachkps.supabase.co'
  const inbox='fixture@example.invalid'
  const env={SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:'fixture',KEZ_SEND_KEY:'fixture',KEZ_TEST_INBOX:inbox}
  const sent=[],settled=[]
  let serve,due=false
  const request=async(target,opts)=>{
    const body=JSON.parse(opts.body)
    if(target===url+'/rest/v1/rpc/kez_timer_valid')return Response.json(true)
    if(target===url+'/rest/v1/rpc/kez_transport'){
      if(body.op==='settle'){settled.push(body.arg);return Response.json(true)}
      if(!due)return Response.json(null)
      due=false
      return Response.json({id:'fixture',recipient:'other@example.invalid',kind:'welcome',summary:{}})
    }
    assert.equal(target,'https://api.resend.com/emails')
    sent.push([opts.headers['Idempotency-Key'],body])
    if(sent.length===1)throw Error('lost acknowledgement')
    return Response.json({id:'accepted'})
  }
  const fixture=source.replace(/^import .*$/gm,'').replace('d594c60dcd562086d105ad78f4746358b38b45e98f96cad7045d3fcfaa41394a',crypto.createHash('sha256').update(inbox).digest('hex'))
  new Function('Deno','fetch','createHash','timingSafeEqual',fixture)(
    {serve:fn=>{serve=fn},env:{get:k=>env[k]}},request,crypto.createHash,crypto.timingSafeEqual)
  const tick=token=>serve(new Request(url+'/tick',{method:'POST',headers:{authorization:'Bearer '+token}}))
  assert.equal((await tick('invalid')).status,401)
  for(const ready of [true,true,false]){
    due=ready
    assert.equal((await tick('a'.repeat(72))).status,204)
  }
  assert.deepEqual(settled.map(x=>x.retry),[true,false])
  assert.deepEqual(sent.map(x=>x[0]),['kez/fixture','kez/fixture'])
  assert.deepEqual(sent[0],sent[1])
  assert.deepEqual(sent[0][1].to,[inbox])
  assert.ok(sent[0][1].html.includes(site+'/'))
  assert.ok(sent[0][1].text.includes(site+'/'))
})
