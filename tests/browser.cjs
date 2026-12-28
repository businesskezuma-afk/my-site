const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:process.env.EDGE?'msedge':undefined})
try{
for(const configured of [false,true]){
const p=await b.newPage({serviceWorkers:'block'})
p.setDefaultTimeout(3200)
const calls=[],errors=[]
let staff=false,elevated=false,enrolled=false
p.on('pageerror',e=>errors.push(e.message))
p.on('dialog',d=>d.accept())
await p.routeWebSocket(/.*/,ws=>ws.close())
await p.route('**/*',r=>{
const u=new URL(r.request().url())
if(u.host==='cdn.jsdelivr.net')return r.fulfill({path:'node_modules/@supabase/supabase-js/dist/umd/supabase.js',contentType:'application/javascript'})
if(u.hostname.endsWith('supabase.co'))errors.push('live request')
if(u.hostname!=='test.invalid')return r.abort()
if(u.pathname==='/api/browser-config')return r.fulfill({contentType:'application/javascript',body:'window.kezSandbox='+(configured?JSON.stringify({url:'https://test.invalid',key:'test'}):'null')})
if(u.pathname.startsWith('/auth/')){
calls.push(u.pathname)
const user={id:'test',email:'tester@example.invalid',email_confirmed_at:'2026-01-01',app_metadata:{},user_metadata:{support_admin:true,full_name:'Tester'}}
if(staff){
  user.app_metadata.store_admin=true
  user.factors=enrolled?[{id:'fixture',factor_type:'totp',status:'verified'}]:[]
  if(u.pathname.endsWith('/factors'))return r.fulfill({json:{id:'fixture',type:'totp',totp:{qr_code:'<svg xmlns="http://www.w3.org/2000/svg"></svg>'}}})
  if(u.pathname.endsWith('/challenge'))return r.fulfill({json:{id:'challenge'}})
  if(u.pathname.endsWith('/verify')){
    if(r.request().postDataJSON().code!=='123456')return r.fulfill({status:422,json:{message:'Invalid code'}})
    enrolled=elevated=true
    return r.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,token_type:'bearer',user}})
  }
}
if(u.pathname.endsWith('/signup'))return r.fulfill({json:user})
if(u.pathname.endsWith('/verify'))return r.fulfill({status:403,json:{message:'bad code'}})
if(u.pathname.endsWith('/token'))return r.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,user,token_type:'bearer'}})
return r.fulfill({json:u.pathname.endsWith('/user')?user:{}})
}
if(u.pathname.endsWith('/rpc/staff_mfa_ok'))return r.fulfill({json:elevated})
if(u.pathname.startsWith('/rest/'))return r.fulfill({json:[]})
const path='.'+(u.pathname==='/'?'/index.html':u.pathname)
return fs.existsSync(path)?r.fulfill({path}):r.abort()
})
await p.addInitScript(()=>localStorage.setItem('custom_current_user','{"id":1}'))
await p.goto('https://test.invalid/')
console.log('load',errors)
assert.equal(await p.evaluate(()=>localStorage.getItem('custom_current_user')),null)
for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
await p.setViewportSize({width,height})
await p.click('#authNavBtn')
await p.click('#forgotPasswordLinkRow a')
assert(await p.locator('#authPassword').isHidden())
assert.equal(await p.locator('#authSubmitBtn').isDisabled(),!configured)
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('img[src="kezuma.webp"]').naturalWidth===2172 && document.querySelector('meta[property="og:image"]').content.endsWith('/kezuma-preview.jpg')))
if(configured)await p.screenshot({path:'../email-'+name+'.png'})
await p.click('#authToggleLink')
await p.click('#authToggleLink')
assert(await p.locator('#authName').isVisible())
await p.click('#authModal .modal-close')
}
if(configured){
await p.click('#authNavBtn')
await p.click('#authToggleLink')
await p.fill('#authName','Test User')
await p.fill('#authEmail','tester@example.invalid')
await p.fill('#authPassword','synthetic1234')
await p.fill('#authConfirm','synthetic1234')
await p.click('#authSubmitBtn')
await p.waitForFunction(()=>document.querySelector('#authTitle').textContent==='Customer Login')
await p.click('#forgotPasswordLinkRow a')
await p.fill('#authEmail','tester@example.invalid')
await p.click('#authSubmitBtn')
await p.waitForFunction(()=>!document.querySelector('#authSubmitBtn').disabled)
assert.deepEqual(calls,['/auth/v1/signup','/auth/v1/recover'])
await p.goto('https://test.invalid/?code=test')
await p.getByText('Choose a new password').waitFor({state:'visible'})
await p.fill('#authPassword','synthetic1234')
await p.fill('#authConfirm','doesnotmatch')
await p.click('#authSubmitBtn')
assert.equal(await p.textContent('#authSubtitle'),'Passwords do not match.')
await p.fill('#authConfirm','synthetic1234')
await p.click('#authSubmitBtn')
await p.waitForFunction(()=>document.querySelector('#authTitle').textContent==='Customer Login')
assert(calls.includes('/auth/v1/logout'))
await p.fill('#authEmail','tester@example.invalid')
await p.fill('#authPassword','synthetic1234')
await p.click('#authSubmitBtn')
await p.locator('#authModal').waitFor({state:'hidden'})
await p.click('#authNavBtn')
await p.locator('#dashboardModal').waitFor({state:'visible'})
await p.goto('https://test.invalid/?error=expired')
await p.getByText(/This link expired/).waitFor({state:'visible'})
await p.goto('https://test.invalid/?check=invalid#type=recovery&token_hash='+'a'.repeat(64))
await p.getByText(/This link expired/).waitFor({state:'visible'})
assert(!p.url().includes('token_hash'))
assert(calls.includes('/auth/v1/verify'))
await p.goto('https://test.invalid/admin.html')
await p.fill('#adminEmail','tester@example.invalid')
await p.fill('#adminPassword','synthetic1234')
await p.click('#loginBtn')
await p.waitForFunction(()=>!document.querySelector('#loginBtn').disabled)
assert(await p.locator('#adminContent').isHidden())
staff=true
for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
  elevated=false
  await p.setViewportSize({width,height})
  await p.fill('#adminEmail','staff@example.invalid')
  await p.fill('#adminPassword','synthetic1234')
  await p.click('#loginBtn')
  await p.locator('#staffCode').waitFor({state:'visible'})
  assert.equal(await p.locator('#staffQR').isVisible(),!enrolled)
  assert(await p.locator('#adminContent').isHidden())
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  // Screenshots only use the local fixture. Never capture real enrollment secrets.
  await p.screenshot({path:'../staff-mfa-'+name+'.png',mask:[p.locator('#staffQR')]})
  await p.fill('#staffCode','000000')
  await p.click('#verifyStaff')
  await p.getByText(/Verification failed/).waitFor({state:'visible'})
  assert(await p.locator('#adminContent').isHidden())
  await p.fill('#staffCode','123456')
  await p.click('#verifyStaff')
  await p.locator('#adminContent').waitFor({state:'visible'})
  assert.equal(await p.locator('#staffQR').getAttribute('src'),null)
  elevated=false
  await Promise.all([p.waitForEvent('load'),p.evaluate(()=>checkSession())])
  assert(await p.locator('#adminContent').isHidden())
}
}
console.log(configured,calls,errors)
assert.deepEqual(errors,[])
await p.close()
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
