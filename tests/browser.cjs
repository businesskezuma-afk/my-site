const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:process.env.EDGE?'msedge':undefined})
try{
for(const configured of [false,true]){
const p=await b.newPage({serviceWorkers:'block'})
p.setDefaultTimeout(3200)
const inbox=new Map(),issued=new Set()
function deliver(type){
  const token=require('crypto').randomBytes(32).toString('hex')
  const html=fs.readFileSync('supabase/templates/'+type+'.html','utf8')
    .replaceAll('{{ .SiteURL }}','https://test.invalid/').replaceAll('{{ .TokenHash }}',token).replaceAll('&amp;','&')
  inbox.set(type,html.match(/href="([^"]+token_hash=[^"]+)"/)[1])
  issued.add(type+token)
}
let stock=25,staff=false,unread=1,profile={}
const calls=[],errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('dialog',d=>d.accept())
await p.routeWebSocket(/.*/,ws=>ws.close())
await p.route('**/*',r=>{
const u=new URL(r.request().url())
if(u.host==='cdn.jsdelivr.net')return r.fulfill({path:'node_modules/@supabase/supabase-js/dist/umd/supabase.js',contentType:'application/javascript'})
if(u.hostname.endsWith('supabase.co'))errors.push('live request')
if(u.hostname!=='test.invalid')return r.abort()
if(u.pathname==='/api/browser-config')return r.fulfill({contentType:'application/javascript',body:'window.kezSandbox='+(configured?JSON.stringify({url:'https://test.invalid',key:'test'}):'null')})
if(u.pathname==='/api/support'){
 const {op}=r.request().postDataJSON()
 return r.fulfill({json:op==='history'?[{order_id:'ORD-TEST-1024',game:'Blox Fruits',payment_method:'GCash',status:'Processing',quantity:2,unit_price:30,price:'₱60',inventory_state:'held',item_id:'ITEM-TEST',placed_at:'2026-12-26'}]:{}})
}
if(u.pathname==='/rest/v1/rpc/kez_inbox'){
 if(r.request().postDataJSON().mark!==null)unread=0
 return r.fulfill({json:{count:unread,rows:[{id:1,kind:'Order placed',reference:'ORD-TEST-1024',happened:'2026-12-26',unread:!!unread}]}})
}
if(u.pathname.startsWith('/auth/')){
 if(r.request().method()==='PUT')Object.assign(profile,r.request().postDataJSON().data||{})
calls.push(u.pathname)
const user={id:'test',email:'tester@example.invalid',email_confirmed_at:'2026-01-01',app_metadata:staff?{store_admin:true}:{},user_metadata:{...profile,support_admin:true,full_name:'Tester'}}
if(u.pathname.endsWith('/signup')){deliver('signup');return r.fulfill({json:user})}
if(u.pathname.endsWith('/verify')){
 const {type,token_hash}=r.request().postDataJSON()
 if(issued.delete(type+token_hash))return r.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,user,token_type:'bearer'}})
}
if(u.pathname.endsWith('/verify'))return r.fulfill({status:403,json:{message:'bad code'}})
if(u.pathname.endsWith('/token'))return r.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,user,token_type:'bearer'}})
return r.fulfill({json:u.pathname.endsWith('/user')?user:{}})
}
if(u.pathname==='/rest/v1/accounts')return r.fulfill({json:[{id:'ITEM-TEST',listing_type:'Item',game:'Blox Fruits',account:'Sandbox fruit',price:30,status:'Available',product_description:'Sandbox item\nDelivery through Live Support'}]})
if(u.pathname==='/rest/v1/rpc/kez_stock')return r.fulfill({json:[{product:'ITEM-TEST',available:stock,low:stock<=3,minutes:15}]})
if(u.pathname==='/rest/v1/rpc/kez_stock_admin')return r.fulfill({json:[{product:'ITEM-TEST',total:25,held:0,threshold:3,minutes:15}]})
if(u.pathname.startsWith('/rest/'))return r.fulfill({json:[]})
const path='.'+(u.pathname==='/'?'/index.html':u.pathname)
return fs.existsSync(path)?r.fulfill({path}):r.abort()
})
await p.addInitScript(()=>location.hostname==='test.invalid' && localStorage.setItem('custom_current_user','{"id":1}'))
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
await p.locator('#orderCounts strong').first().waitFor()
assert.equal(await p.locator('#orderCounts strong').first().textContent(),'1')
for(const width of [390,1440]){
 await p.setViewportSize({width,height:920})
 for(const [tab,name] of [['Orders','orders'],['Profile','profile'],['Inbox','notifications']]){
  await p.click('#tabBtn'+tab)
  if(tab==='Inbox')await p.getByText('Order placed',{exact:true}).waitFor()
  console.log(name,width,await p.locator('#dashboardModal .modal-box').evaluate(e=>[e.clientWidth,e.scrollWidth,...Array.from(e.querySelectorAll('*')).filter(n=>n.getBoundingClientRect().right>e.getBoundingClientRect().right+1).map(n=>n.id||n.className).slice(0,6)]))
  assert(await p.locator('#dashboardModal .modal-box').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  await p.screenshot({path:'../'+name+'-'+width+'.png'})
 }
}
await p.getByText('Mark all read',{exact:true}).click()
await p.waitForFunction(()=>document.getElementById('inboxCount').textContent==='0')
await p.click('#tabBtnProfile')
await p.fill('#robloxName','TestPlayer')
await p.locator('#dashTabProfile form button[type=submit]').click()
await p.waitForFunction(()=>document.getElementById('dashUserName').textContent==='Tester')
await p.click('#dashboardModal .modal-close')
await p.click('#authNavBtn')
await p.click('#tabBtnProfile')
assert.equal(await p.inputValue('#robloxName'),'TestPlayer')
await p.goto('https://test.invalid/?stock')
await p.getByText('25 in stock').first().waitFor()
stock=10
await p.evaluate(()=>loadAccounts())
await p.getByText('10 in stock').first().waitFor()
for(const width of [320,375,390,768,1440]){
 await p.setViewportSize({width,height:900})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.locator('#accountGrid .buy-btn').first().scrollIntoViewIfNeeded()
 if([390,1440].includes(width))await p.screenshot({path:'../store-'+width+'.png'})
 await p.locator('#accountGrid .buy-btn').first().click()
 await p.fill('#units','2')
 assert((await p.innerText('#qtySummary')).includes('60.00'))
 assert.equal(await p.locator('#qtyDesc script').count(),0)
 if([390,1440].includes(width))await p.screenshot({path:'../quantity-'+width+'.png'})
 await p.evaluate(()=>{accounts[0].product_description='<script>alert(1)</script>';openCheckoutModal('ITEM-TEST')})
 assert.equal(await p.locator('#qtyDesc script').count(),0)
 await p.evaluate(()=>{accounts[0].product_description='Sandbox item\\nDelivery through Live Support'})
 await p.fill('#units','11')
 assert(await p.locator('#placeOrderBtn').isDisabled())
 await p.click('#checkoutModal .modal-close')
}
stock=0;await p.evaluate(()=>loadAccounts())
assert(await p.locator('#accountGrid .buy-btn').first().isDisabled())
await p.goto('https://test.invalid/?error=expired')
await p.getByText(/This link expired/).waitFor({state:'visible'})
await p.goto('https://test.invalid/?check=invalid#type=recovery&token_hash='+'a'.repeat(64))
await p.getByText(/This link expired/).waitFor({state:'visible'})
assert(!p.url().includes('token_hash'))
assert(calls.includes('/auth/v1/verify'))
await p.goto('about:blank')
await p.goto(inbox.get('signup'))
await p.getByText('Email verified. You are signed in.').waitFor()
assert(!p.url().includes('token_hash'))
await p.goto('about:blank')
await p.goto(inbox.get('signup'))
await p.getByText(/This link expired/).waitFor()
const {invite}=require('../scripts/invite-legacy.cjs')
const url='https://hbldnqkdsigpidachkps.supabase.co'
await invite([{legacy_id:1,email:'tester@example.invalid',reviewed:true}],{
 VERCEL_ENV:'preview',SUPPORT_ENV:'preview',SUPABASE_URL:url,SUPPORT_SUPABASE_URL:url,
 SITE_URL:'https://kezrblx-git-feature-resend-email-auth-businesskezuma-2312.vercel.app',
 SUPABASE_SERVICE_ROLE_KEY:'offline',TEST_EMAIL:'tester@example.invalid'
},async endpoint=>{assert.equal(new URL(endpoint).pathname,'/auth/v1/invite');deliver('invite');return Response.json({})})
await p.goto(inbox.get('invite'))
await p.getByText('Choose a new password').waitFor()
assert(!p.url().includes('token_hash'))
await p.fill('#authPassword','synthetic1234')
await p.fill('#authConfirm','synthetic1234')
await p.click('#authSubmitBtn')
await p.waitForFunction(()=>document.querySelector('#authTitle').textContent==='Customer Login')
await p.goto(inbox.get('invite'))
await p.getByText(/This link expired/).waitFor()
assert.equal(issued.size,0)
await p.goto('https://test.invalid/admin.html')
await p.fill('#adminEmail','tester@example.invalid')
await p.fill('#adminPassword','synthetic1234')
await p.click('#loginBtn')
await p.waitForFunction(()=>!document.querySelector('#loginBtn').disabled)
assert(await p.locator('#adminContent').isHidden())
staff=true
await p.fill('#adminEmail','staff@example.invalid')
await p.fill('#adminPassword','synthetic1234')
await p.click('#loginBtn')
await p.locator('#stockList .kline').first().waitFor()
await p.locator('#stockList').scrollIntoViewIfNeeded()
await p.screenshot({path:'../stock-list.png'})
await p.locator('#stockList').getByText('Edit',{exact:true}).click()
assert.equal(await p.inputValue('#stockCount'),'25')
for(const width of [390,1440]){
 await p.setViewportSize({width,height:900})
 await p.locator('#stockEditor').scrollIntoViewIfNeeded()
 await p.screenshot({path:'../inventory-'+width+'.png'})
}
}
console.log(configured,calls,errors)
assert.deepEqual(errors,[])
await p.close()
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
