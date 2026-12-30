const test=require('node:test')
const assert=require('node:assert/strict')
test('maintenance stops all endpoints before side effects and releases cleanly',async t=>{
  const env=process.env.KEZ_MAINTENANCE
  t.after(()=>{if(env===undefined)delete process.env.KEZ_MAINTENANCE;else process.env.KEZ_MAINTENANCE=env})
  process.env.KEZ_MAINTENANCE='1'
  for(const name of ['inventory','support','browser-config','inventory-lab']){
    const headers={}
    const res={setHeader(k,v){headers[k]=v},end(){}}
    await require('../api/'+name)({},res)
    assert.equal(res.statusCode,503)
    assert.equal(headers['Retry-After'],'60')
  }
  for(const name of ['dispatch','webhook']){
    const api=await import('../api/email-'+name+'.mjs')
    assert.equal((await api.default.fetch({method:'POST'})).status,503)
  }
  delete process.env.KEZ_MAINTENANCE
  const gate=require('../lib/maintenance.cjs')
  assert.equal(gate.guard(()=>42)(),42)
  assert.equal(gate.response(),null)
})
