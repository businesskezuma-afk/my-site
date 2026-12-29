const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:process.env.EDGE?'msedge':undefined})
try{
for(const configured of [false,true]){
const p=await b.newPage({serviceWorkers:'block'})
p.setDefaultTimeout(5500)
const products=[{id:'ITEM-TEST',listing_type:'Item',game:'Blox Fruits',account:'Sandbox fruit',price:30,status:'Available',product_description:'Sandbox item\nDelivery through Live Support\n<script>alert(1)</script>'}]
// React effects can mount in either order. Advance all active 30s callbacks.
await p.addInitScript(()=>{
  const schedule=window.setInterval,cancel=window.clearInterval,active=new Map()
  window.setInterval=(fn,ms,...args)=>{
    const id=schedule(fn,ms,...args)
    if(ms===30000)active.set(id,()=>fn(...args))
    return id
  }
  window.clearInterval=id=>{active.delete(id);cancel(id)}
  window.testTick=()=>{for(const tick of [...active.values()])tick()}
})
const inbox=new Map(),issued=new Set()
function deliver(type){
  const token=require('crypto').randomBytes(32).toString('hex')
  const html=fs.readFileSync('supabase/templates/'+type+'.html','utf8')
    .replaceAll('{{ .SiteURL }}','https://test.invalid/').replaceAll('{{ .TokenHash }}',token).replaceAll('&amp;','&')
  inbox.set(type,html.match(/href="([^"]+token_hash=[^"]+)"/)[1])
  issued.add(type+token)
}
let guestOrder=false,stock=25,staff=false,unread=1,profile={}
let claim=null
const calls=[],errors=[]
const staffActions=[],reviewsSent=[]
let failStaffRefresh=false
let elevated=false,enrolled=false
let settings={revision:1,notice:'Test storefront',contact:'sample.store',gcash:false,bank:true,warning:4,minutes:20}
p.on('pageerror',e=>errors.push(e.message))
p.on('dialog',d=>d.accept())
await p.routeWebSocket(/.*/,ws=>ws.close())
await p.route('**/*',r=>{
const u=new URL(r.request().url())
if(u.hostname==='test.invalid'&&['/store-controls.js','/image.js','/fields.js'].includes(u.pathname))return r.fulfill({path:'app/services'+u.pathname,contentType:'application/javascript'})
if(u.hostname.endsWith('supabase.co'))errors.push('live request')
if(u.hostname!=='test.invalid')return r.abort()
if(u.pathname==='/rest/v1/rpc/kez_recovery'){
 const {op,input}=r.request().postDataJSON()
 if(op==='request')claim={code:input.code,id:'request-123',state:'Pending'}
 if(op==='mine')return r.fulfill({json:claim?[claim]:[]})
 if(op==='queue')return r.fulfill({json:claim?[{...claim,customer:'customer-456'}]:[]})
 if(op==='approve'&&input.id===claim.id&&input.verified&&input.reference==='CASE-123456')claim=null
 return r.fulfill({json:true})
}
if(u.pathname==='/api/browser-config')return r.fulfill({json:{kezSandbox:configured?{url:'https://test.invalid',key:'test'}:null}})
if(u.pathname==='/api/support'){
 const payload=r.request().postDataJSON()
 const {op,thread}=payload
 if(payload.staff && ['reply','human','archive'].includes(op)){
   staffActions.push(payload)
   if(op==='reply'&&staffActions.filter(x=>x.op==='reply').length===1){
     failStaffRefresh=true
     return r.fulfill({status:503,json:{message:'Simulated failure'}})
   }
   return r.fulfill({json:{}})
 }
 if(payload.staff&&op==='list'&&failStaffRefresh)return r.abort()
 if(op==='review')reviewsSent.push(payload)
 if(op==='history'&&r.request().headers().referer?.includes('vouch.html'))return r.fulfill({json:[{order_id:'ORD-TEST1024',status:'Completed',game:'Blox Fruits',price:30,item_id:'ITEM-TEST'}]})
 if(op==='list')return r.fulfill({json:['human','archived'].map(mode=>({id:mode+'12345678',mode,waiting:mode==='human',updated_at:'2026-12-26'}))})
 if(op==='read')return r.fulfill({json:{thread:thread||'customer',mode:thread?.startsWith('archived')?'archived':'human',posts:[{actor:'customer',seq:1,body:'Available pa po ang Sandbox fruit?'},{actor:'admin',seq:2,body:'Check the stock count on the listing before checkout.'}]}})
 return r.fulfill({json:op==='history'?[{order_id:'ORD-TEST-1024',game:'Blox Fruits',payment_method:'GCash',status:'Processing',quantity:2,unit_price:30,price:'₱60',inventory_state:'held',item_id:'ITEM-TEST',placed_at:'2026-12-26'}]:{}})
}
if(guestOrder&&u.pathname==='/rest/v1/orders')return r.fulfill({json:[{order_id:'ORD-GUEST01',status:'Processing',payment_method:'GCash',price:'30'}]})
if(guestOrder&&u.pathname==='/rest/v1/rpc/kez_payment_states')return r.fulfill({json:{'ORD-GUEST01':'guest'}})
if(u.pathname==='/rest/v1/orders')return r.fulfill({json:['held','expired','sold'].map((state,i)=>({order_id:'ORD-SAMPLE'+i,status:i===1?'Cancelled':'Processing',inventory_state:state,reserved_until:i===1?'2020-01-01':'2099-01-01',quantity:1,unit_price:30,price:'30',payment_method:'GCash',customer_name:'Test buyer',item_id:'ITEM-TEST',date_added:'2026-12-26'}))})
if(u.pathname==='/rest/v1/rpc/kez_payment_states')return r.fulfill({json:{'ORD-SAMPLE0':'submitted','ORD-SAMPLE1':'reconcile','ORD-SAMPLE2':'verified'}})
if(u.pathname==='/rest/v1/rpc/kez_controls')return r.fulfill({json:settings})
if(u.pathname==='/rest/v1/rpc/kez_save_controls'){
 const {expected,...next}=r.request().postDataJSON()
 if(!staff||expected!==settings.revision)return r.fulfill({status:403,json:{}})
 settings={...next,revision:expected+1}
 return r.fulfill({json:settings})
}
if(u.pathname==='/rest/v1/rpc/kez_inbox'){
 if(r.request().postDataJSON().mark!==null)unread=0
 return r.fulfill({json:{count:unread,rows:[{id:1,kind:'Order placed',reference:'ORD-TEST-1024',happened:'2026-12-26',unread:!!unread}]}})
}
if(u.pathname.startsWith('/auth/')){
 if(r.request().method()==='PUT')Object.assign(profile,r.request().postDataJSON().data||{})
calls.push(u.pathname)
const user={id:'test',email:'tester@example.invalid',email_confirmed_at:'2026-01-01',app_metadata:staff?{store_admin:true,support_admin:true}:{},user_metadata:{...profile,support_admin:true,full_name:'Tester'}}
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
if(u.pathname.endsWith('/signup')){deliver('signup');return r.fulfill({json:user})}
if(u.pathname.endsWith('/verify')){
 const {type,token_hash}=r.request().postDataJSON()
 if(issued.delete(type+token_hash))return r.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,user,token_type:'bearer'}})
}
if(u.pathname.endsWith('/verify'))return r.fulfill({status:403,json:{message:'bad code'}})
if(u.pathname.endsWith('/token'))return r.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,user,token_type:'bearer'}})
return r.fulfill({json:u.pathname.endsWith('/user')?user:{}})
}
if(u.pathname.endsWith('/rpc/staff_mfa_ok'))return r.fulfill({json:elevated})
if(u.pathname==='/rest/v1/accounts')return r.fulfill({json:products})
if(u.pathname==='/rest/v1/rpc/kez_stock')return r.fulfill({json:[{product:'ITEM-TEST',available:stock,low:stock<=3,minutes:15}]})
if(u.pathname==='/rest/v1/rpc/kez_stock_admin')return r.fulfill({json:[{product:'ITEM-TEST',total:25,held:0,threshold:3,minutes:15}]})
if(u.pathname==='/rest/v1/rpc/kez_store_metrics')return r.fulfill({json:{products:1,available:1,units:25,low:0,sold_out:0,orders:16,pending:4,completed:10,cancelled:2,revenue:720,customers:11,support:1,trend:[2,3,4,1,6].map((orders,i)=>({orders,sales:[60,120,180,0,360][i],day:'2026-12-'+(22+i)}))}})
if(['/rest/v1/vouches','/rest/v1/rpc/kez_reviews'].includes(u.pathname))return r.fulfill({json:[5,2,4].map((rating,i)=>({id:i,date_added:'2026-12-26',customer_name:['A***','J***','M***'][i],rating,verified:i!==2,status:i?'Approved':'Pending',feedback:['Clear instructions and quick delivery.','Matagal ang hintay.','<img src=x>'][i],game:'Blox Fruits',staff_response:i===1?'Sorry for the wait. Please contact our support team.':''}))})
if(u.pathname.startsWith('/rest/'))return r.fulfill({json:[]})
const path='./out'+(u.pathname==='/'?'/index.html':u.pathname)
return fs.existsSync(path)?r.fulfill({path}):r.abort()
})
await p.addInitScript(()=>location.hostname==='test.invalid' && localStorage.setItem('custom_current_user','{"id":1}'))
await p.goto('https://test.invalid/')
await p.locator('[data-marketplace=ready]').waitFor({state:'attached'})
assert(await p.evaluate(()=>window.handleSearchInput===undefined))
console.log('load',errors)
assert.equal(await p.evaluate(()=>localStorage.getItem('custom_current_user')),null)
for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
await p.setViewportSize({width,height})
assert.equal(await p.locator('#minPHP,#maxPHP,#availableOnly,[aria-label="Price and stock filters"]').count(),0)
assert.equal(await p.locator('#sortSelect,#searchInput').count(),2)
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
await p.locator('#accountGrid .wishlist-btn').first().click()
await p.click('#authNavBtn')
await p.locator('#dashboardModal').waitFor({state:'visible'})
await p.locator('#orderCounts strong').first().waitFor()
assert.equal(await p.locator('#orderCounts strong').first().textContent(),'1')
await p.click('#tabBtnWishlist')
await p.locator('#userWishlistList .chat-order-card').first().waitFor()
await p.getByRole('button',{name:'Remove',exact:true}).click()
await p.getByText(/You have no saved wishlist items/).waitFor()
await p.click('#tabBtnOrders')
await p.locator('#userOrdersList .chat-order-card').first().waitFor()
await p.fill('#orderSearch','not-a-real-order')
await p.getByText('No matching orders.').waitFor()
await p.fill('#orderSearch','')
await p.getByText('Recover a past order',{exact:true}).click()
await p.getByText('No requests to show.').waitFor()
await p.getByPlaceholder('Original order code').fill('QA-OLD')
await p.getByRole('button',{name:'Request review'}).click()
await p.getByText('Request ID request-123').waitFor()
assert.equal(claim.code,'QA-OLD')
await p.getByText('Recover a past order',{exact:true}).click()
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
await p.getByRole('button',{name:'SAVE CHANGES',exact:true}).click()
await p.waitForFunction(()=>document.getElementById('dashUserName').textContent==='Tester')
await p.click('#dashboardModal .modal-close')
await p.click('#authNavBtn')
await p.click('#tabBtnProfile')
assert.equal(await p.inputValue('#robloxName'),'TestPlayer')
await p.goto('https://test.invalid/?stock')
await p.getByText('25 in stock').first().waitFor()
await p.getByText('Test storefront',{exact:true}).waitFor()
assert.equal(await p.inputValue('#orderPaymentMethod'),'MariBank')
assert(await p.locator('.pay-badge.gcash').isHidden())
assert.equal(await p.locator('[data-store-contact]').first().getAttribute('href'),'https://www.facebook.com/sample.store')
stock=10
await p.evaluate(()=>window.testTick())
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
 assert((await p.textContent('#qtyDesc')).includes('<script>'))
 assert.equal(await p.locator('#qtyDesc script').count(),0)

 await p.fill('#units','11')
 assert(await p.locator('#placeOrderBtn').isDisabled())
 await p.click('#checkoutModal .modal-close')
}

  products.push({status:'Available',id:'DG-TEST',game:'Digital Goods',listing_type:'Account',account:'Test info',
    price:50,product_description:'First line\n<em>Plain text</em>'})
await p.evaluate(()=>window.testTick())
await p.locator('#accountGrid .buy-btn').nth(1).click()
assert.equal(await p.textContent('.product-description p'),'First line\n<em>Plain text</em>')
assert.equal(await p.locator('.product-description em').count(),0)
await p.click('#checkoutModal .modal-close');products.pop();await p.locator('#accountGrid .buy-btn').first().click()
assert.equal(await p.locator('.product-description').count(),0)
await p.click('#checkoutModal .modal-close')
stock=0;await p.evaluate(()=>window.testTick());await p.locator('#accountGrid .buy-btn:disabled').first().waitFor()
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
  await Promise.all([p.waitForEvent('load'),p.evaluate(()=>window.testTick())])
  assert(await p.locator('#adminContent').isHidden())
}
await p.fill('#adminEmail','staff@example.invalid')
await p.fill('#adminPassword','synthetic1234')
await p.click('#loginBtn')
await p.fill('#staffCode','123456')
await p.click('#verifyStaff')
await p.locator('#stockList .kline').first().waitFor()
async function capture(label,selector){
 for(const width of [320,375,390,768,1440]){
  await p.setViewportSize({width,height:900})
  await p.evaluate(sel=>document.querySelector(sel).scrollIntoView({block:'start',behavior:'instant'}),selector)
  if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))errors.push(label+width+await p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth&&!e.closest('table')).slice(0,3).map(e=>e.tagName+e.id+'.'+e.className).join()))
  if([390,1440].includes(width))await p.screenshot({path:'../'+label+'-'+width+'.png'})
 }
}
await p.locator('#opsStats strong').first().waitFor()
await capture('admin-overview','#adminContent')
await p.getByText('Review order recovery requests').click()
await p.getByPlaceholder('CASE-ABC123').fill('CASE-123456')
const approveLink=p.getByRole('button',{name:'Approve link'})
assert(await approveLink.isDisabled())
await p.locator('.order-recovery input[type=checkbox]').check()
await approveLink.click()
await p.getByText('Review recorded.').waitFor()
assert.equal(claim,null)
await p.getByText('Review order recovery requests').click()
await capture('moderation','#moderation')
await p.getByText('Current revision 1').waitFor()
await p.uncheck('#cfg-bank')
await p.click('#storeOptions button[type=submit],#storeFields button')
await p.getByText('Keep at least one payment method enabled.').waitFor()
await p.check('#cfg-gcash')
await p.check('#cfg-bank')
await p.fill('#cfg-minutes','30')
await p.click('#storeFields button')
await p.getByText('Saved revision 2').waitFor()
assert.equal(settings.minutes,30)
assert.equal(await p.inputValue('#stockTTL'),'30')
await capture('settings','#storeOptions')
await p.selectOption('#paymentFilter','reconcile')
assert.equal(await p.locator('#ordersTableBody tr').count(),1)
assert.match(await p.innerText('#ordersTableBody'),/Manual review/)
assert.equal(await p.locator('#ordersTableBody [data-payment]').count(),0)
await p.selectOption('#paymentFilter','')
assert.equal(await p.locator('#ordersTableBody [data-payment]:visible').count(),1)
assert.equal(await p.locator('#ordersTableBody [data-order-status="Completed"]:enabled').count(),1)
await capture('payment-review','#ordersTableBody')
await p.setViewportSize({width:320,height:850})
assert(await p.evaluate(()=>document.querySelector('#ordersTableBody [data-payment]').getBoundingClientRect().right<=innerWidth))
await p.setViewportSize({width:1440,height:900})
assert.deepEqual(await p.evaluate(async()=>{
 const {createStoreControls}=await import('/store-controls.js');const StoreControls=createStoreControls({SandboxStore:{enabled:false},supabaseClient:{supabaseUrl:location.origin}})
 const fake=new File(['<svg/>'],'x.png',{type:'image/png'})
 const png=await new Promise(r=>document.createElement('canvas').toBlob(r,'image/png'))
 const clean=await StoreControls.prepare(new File([png,'private-metadata'],'x.png',{type:'image/png'}))
 const results=[]
 for(const f of [fake,new File([png],'bad.jpg',{type:'image/jpeg'}),new File([new Uint8Array(5242881)],'big.png',{type:'image/png'})]){
   try{await StoreControls.prepare(f);results.push(false)}catch{results.push(true)}
 }
 const url=location.origin+'/storage/v1/object/public/kez-products/products/'+crypto.randomUUID()+'.webp'
 return [clean.type,(await clean.text()).includes('private-metadata'),...results,StoreControls.productURL(url)===url,StoreControls.productURL('https://untrusted.invalid/photo.png'),StoreControls.productURL(url+'.svg')]
}),['image/webp',false,true,true,true,true,'',''])
guestOrder=true
await p.getByRole('button',{name:'Refresh orders'}).click()
await p.locator('#ordersTableBody').getByText(/ORD-GUEST01/).first().waitFor()
guestOrder=false
assert(await p.locator('#ordersTableBody [data-payment]').isVisible())
assert(await p.locator('#ordersTableBody [data-order-status="Completed"]').isDisabled())
await p.getByRole('button',{name:'Refresh orders'}).click()
await p.locator('#stockList').scrollIntoViewIfNeeded()
await p.screenshot({path:'../stock-list.png'})
await p.locator('#stockList').getByText('Edit',{exact:true}).click()
assert.equal(await p.inputValue('#stockCount'),'25')
for(const width of [390,1440]){
 await p.setViewportSize({width,height:900})
 await p.locator('#stockEditor').scrollIntoViewIfNeeded()
 await p.screenshot({path:'../inventory-'+width+'.png'})
}
await p.goto('https://test.invalid/admin-chat.html')
await p.locator('.conv-item').first().click()
await p.locator('.msg-bubble').first().waitFor()
await capture('admin-chat','body')
await p.fill('#chatQuery','no-match')
assert.equal(await p.locator('.conv-item').count(),0)
await p.fill('#chatQuery','')
await p.click('#askHuman')
await p.fill('#adminReplyInput','Synthetic reply')
await p.click('#supportSend')
await p.locator('#supportRetry').waitFor()
await p.locator('#chatInputArea').waitFor({state:'hidden'})
failStaffRefresh=false
await p.click('#supportRetry')
await p.waitForFunction(()=>document.getElementById('adminReplyInput').value==='')
assert.deepEqual(staffActions.map(a=>a.op),['human','reply','reply'])
assert.equal(staffActions[1].thread,'human12345678')
assert(staffActions[1].request)
assert.equal(staffActions[1].request,staffActions[2].request)
assert.deepEqual(staffActions[1],staffActions[2])
await p.click('#archiveChat')
await p.waitForFunction(()=>!document.getElementById('archiveChat').disabled)
assert.equal(staffActions.at(-1).op,'archive')
await p.selectOption('#chatFilter','archived')
await p.locator('.conv-item').filter({hasText:'archived'}).first().click()
await p.waitForFunction(()=>document.querySelector('#chatHeaderTitle').textContent.includes(' · archived'))
assert(await p.locator('#chatInputArea').isHidden())
await p.goto('https://test.invalid/reviews.html')
await p.locator('.reviewTile').first().waitFor()
assert.equal(await p.locator('.reviewTile img').count(),0)
await capture('reviews','body')
await p.selectOption('#reviewStars','2')
assert.equal(await p.locator('.reviewTile').count(),1)
await p.selectOption('#reviewStars','')
await p.selectOption('#reviewSort',{label:'Lowest rating'})
assert.equal(await p.locator('.reviewTile .stars').first().textContent(),'★★')
await p.fill('#reviewQuery','Matagal')
assert.equal(await p.locator('.reviewTile').count(),1)
await p.goto('https://test.invalid/vouch.html')
await p.fill('#vouchOrderCode','ORD-TEST1024')
await p.getByText(/Verified & Completed/).waitFor()
await p.fill('#vouchOrderCode','ORD-OTHER12')
assert.equal(await p.inputValue('#vouchGame'),'')
await p.getByText(/original checkout browser/).waitFor()
await p.fill('#vouchOrderCode','ORD-TEST1024')
await p.getByText(/Verified & Completed/).waitFor()
await p.fill('#customerName','Test buyer')
await p.click('.star[data-value="2"]')
await p.fill('#vouchFeedback','Matagal ang hintay.')
await capture('vouch','body')
await p.click('#submitBtn')
await p.locator('#successContainer').waitFor()
assert.equal(reviewsSent.length,1)
assert.equal(reviewsSent[0].rating,2)
assert.equal(reviewsSent[0].code,'ORD-TEST1024')
await p.goto('https://test.invalid/')
await p.click('.chat-widget-btn')
await p.getByText('Available pa po ang Sandbox fruit?').waitFor()
await capture('support','body')
}
console.log(configured,calls,errors)
assert.deepEqual(errors,[])
await p.close()
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
