const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {handler}=require('../lib/inventory')
const {randomUUID}=require('node:crypto')
;(async()=>{
const browser=await chromium.launch({channel:'msedge'})
try{
 const p=await browser.newPage({serviceWorkers:'block'})
 p.setDefaultTimeout(5000)
 const errors=[],alerts=[];p.on('pageerror',e=>console.log(e.message));p.on('dialog',d=>console.log(d.message()))
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{alerts.push(d.message());await d.dismiss()})
 await p.routeWebSocket(/.*/,s=>s.close())
 let conflict,held=0,rows=[];let gem=25,stock=5,state=null,key=randomUUID(),image=null,session='',uploaded=false
 const items=()=>[{id:'LAB-ITEM',title:'Sandbox fruit',price:30,units:stock,available:stock-held,reserved:held},{id:'LAB-GEM',title:'Sandbox gem',price:45,units:gem,available:gem,reserved:0}]
 const api=handler({VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/marketplace-inventory-ui-upgrade',INVENTORY_LAB_ACCESS:'sb_publishable_test:'+randomUUID()},async(url,opt)=>{
  if(url.includes('/storage/')){assert.equal(opt.body.toString('ascii',8,16),'WEBPVP8 ');uploaded=true;return Response.json({})}
  if(url.endsWith('kez_lab_staff')){assert(opt.headers.authorization.startsWith('Bearer '));return Response.json({key})}
  const {action,qty,rid_in:rid}=JSON.parse(opt.body)
  if(action==='prepare')return Response.json({key})
  if(action==='publish')image=key
  if(action==='checkout'&&qty>stock)return Response.json({error:'unavailable'})
  if(action==='checkout'){stock-=qty;state='held'}
  if(action==='report')state='submitted'
  if(action==='cancel'){stock+=2;state='cancelled'}
  return Response.json({items:items(),available:stock,state,code:rid,quantity:2,total:60,expires:new Date(Date.now()+45000),image})
 })
 await p.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({path:'node_modules/@supabase/supabase-js/dist/umd/supabase.js',contentType:'application/javascript'})
  if(u.hostname==='hbldnqkdsigpidachkps.supabase.co'&&u.pathname.endsWith(key+'.webp'))return r.fulfill({path:'kezuma.webp'})
  if(u.hostname==='hbldnqkdsigpidachkps.supabase.co'){
    const user={id:key,email:'test@example.com',email_confirmed_at:new Date().toISOString(),factors:[{id:'lab',factor_type:'totp',status:'verified'}]}
    if(u.pathname.endsWith('/kez_lab_member'))return r.fulfill({json:true})
    if(u.pathname.endsWith('/challenge'))return r.fulfill({json:{id:'challenge'}})
    if(u.pathname.endsWith('/verify'))return r.fulfill({json:{access_token:randomUUID(),refresh_token:randomUUID(),expires_in:3600,token_type:'bearer',user}})
    if(u.pathname==='/auth/v1/token')return r.fulfill({json:{access_token:randomUUID(),refresh_token:randomUUID(),expires_in:3600,token_type:'bearer',user}})
    if(u.pathname==='/auth/v1/user')return r.fulfill({json:user})
    if(u.pathname==='/rest/v1/rpc/kez_lab_payment_status'){
      assert.deepEqual(req.postDataJSON(),{order_ref:key,item_ref:'LAB-ITEM'})
      return r.fulfill({json:conflict})
    }
    if(u.pathname==='/rest/v1/rpc/kez_lab_catalog'){
      if(req.postDataJSON().action==='reject'){held=0;return r.fulfill({status:400,json:{message:'Inactive'}})}
      if(req.postDataJSON().action==='verify'){held=0;return r.fulfill({json:'already_verified'})}
      if(req.postDataJSON().action==='queue')return r.fulfill({json:held?[{id:key,sku:'LAB-ITEM',qty:held,total:30*held,reported:conflict==='duplicate'}]:[]})
      const {qty:desired,expected,sku_id}=req.postDataJSON()
      if(desired!==undefined){
        if(sku_id==='LAB-GEM'){assert.equal(expected,gem);gem=desired}
        else{assert.equal(sku_id,'LAB-ITEM');assert.equal(expected,stock);stock=desired}
      }
      return r.fulfill({json:{items:items()}})
    }
    if(u.pathname==='/rest/v1/rpc/kez_lab_staff'){
      const {entry,op}=req.postDataJSON()
      if(!req.headers().authorization?.startsWith('Bearer ')||req.headers().authorization.includes('sb_publishable'))return r.fulfill({status:403,json:{message:'Denied'}})
      if(op==='add'||op==='edit')rows=[entry]
      if(op==='status')rows[0].status=entry.status
      return r.fulfill({json:op==='list'?rows:true})
    }
  }
  if(u.hostname!=='test.invalid'){if(u.hostname.endsWith('supabase.co'))errors.push(u.hostname);return r.abort()}
  if(u.pathname==='/api/browser-config')return r.fulfill({contentType:'application/javascript',body:'window.kezSandbox=null;window.inventoryPreview=true;window.labPublicKey="sb_publishable_test"'})
  if(u.pathname==='/api/inventory'){
   const body=req.postDataJSON()
   assert(!body.name&&!body.contact&&!body.payment)
   let status=200
   return api({headers:{...req.headers(),host:u.host,cookie:session},method:'POST',body},{
    setHeader(k,v){if(k==='Set-Cookie')session=v.split(';')[0]},status(n){status=n;return this},json(json){return r.fulfill({status,json})}
   })
  }
  if(u.pathname.startsWith('/api/'))errors.push(u.pathname)
  const path='./out'+u.pathname
  return fs.existsSync(path)?r.fulfill({path}):r.abort()
 })
 const shot=async name=>{
  for(const width of [390,1440]){
   await p.setViewportSize({width,height:900})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.screenshot({path:'../preview-'+name+'-'+width+'.png'})
  }
 }
 await p.goto('https://test.invalid/admin.html')
 assert(await p.locator('#adminContent').isHidden())
 await p.fill('#adminEmail','test@example.com')
 await p.fill('#adminPassword',randomUUID())
 await p.click('#loginBtn')
 await p.fill('#staffCode','123456')
 await p.click('#verifyStaff')
 const units=p.getByLabel(/Total unsold units/)
 for(const n of [0,20,5]){
   await units.fill(String(n))
   await p.getByText('Save stock',{exact:true}).click()
   await p.getByText(n+' total · 0 reserved · '+n+' available',{exact:true}).waitFor()
   assert.equal(stock,n)
 }
 await p.evaluate(()=>window.scrollTo(0,0))
 await p.getByLabel('Inventory item').selectOption('LAB-GEM')
 await p.getByText('25 total · 0 reserved · 25 available').waitFor()
 await units.fill('38')
 await p.getByText('Save stock',{exact:true}).click()
 await p.getByText('38 total · 0 reserved · 38 available').waitFor()
 assert.equal(gem,38)
 assert.equal(stock,5)
 await p.getByLabel('Inventory item').selectOption('LAB-ITEM')
 await p.getByText('5 total · 0 reserved · 5 available').waitFor()
 await shot('multi')
 held=2
 await units.fill('9')
 await p.getByText('Refresh test orders').click()
 await p.getByText('Waiting for payment report').waitFor()
 await p.getByText('5 total · 2 reserved · 3 available').waitFor()
 assert.equal(await units.inputValue(),'9')
 await shot('payment')
 conflict='duplicate'
 await p.getByText('Refresh test orders').click()
 await p.getByText('Verify simulated payment',{exact:true}).click()
 const duplicate=p.getByText('Already verified · LAB-'+key.replaceAll('-','').slice(0,12).toUpperCase()+' · No additional stock deducted.',{exact:true})
 await duplicate.waitFor()
 await duplicate.scrollIntoViewIfNeeded()
 await shot('already-verified')
 for(const [state,message] of [['verified','cannot be cancelled. Payment is already verified.'],['cancelled','was already cancelled.'],['expired','has expired.'],['active','Could not confirm']]){
   conflict=state
   held=2
   await p.getByText('Refresh test orders').click()
   await p.getByText('Cancel test order',{exact:true}).click()
   const notice=p.getByText(message,{exact:false})
   await notice.waitFor()
   assert((await notice.textContent()).includes('LAB-'+key.replaceAll('-','').slice(0,12).toUpperCase()))
   await p.getByText('5 total · 0 reserved · 5 available').waitFor()
   if(state==='verified'){
     await notice.scrollIntoViewIfNeeded()
     await shot('verified-cancellation')
   }
 }
 held=0
 await p.getByText('Refresh stock',{exact:true}).click()
 await p.getByText('5 total · 0 reserved · 5 available').waitFor()
 await p.fill('#itemId','LAB-TEST')
 await p.fill('#itemPrice','60')
 await p.fill('#itemAccount','Sandbox demo')
 await p.setInputFiles('#itemImageFile','kezuma.webp')
 await p.click('#publishBtn')
 await p.locator('#inventoryTableBody img').waitFor()
 assert(uploaded)
 await p.click('.edit-listing')
 await p.fill('#itemPrice','75')
 await p.click('#publishBtn')
 await p.getByText('₱75',{exact:true}).waitFor()
 await p.getByRole('button',{name:'Hide',exact:true}).click()
 await p.getByText('Hidden',{exact:true}).waitFor()
 await p.locator('#inventoryTableBody').scrollIntoViewIfNeeded()
 await shot('staff')
 await p.goto('https://test.invalid/index.html')
 await p.getByText('5 in stock').first().waitFor()
 assert(await p.locator('script[src*="/_next/"]').count()>0)
 assert.equal(await p.locator('meta[property="og:image"]').getAttribute('content'),'https://kezrblx.xyz/kezuma-preview.jpg')
 await p.locator('.hero-banner-card img').evaluate(img=>img.decode())
 await shot('next-store')
 await p.fill('#searchInput','Sandbox gem')
 await p.click('.search-btn')
 await p.locator('#clearButton').click()
 await p.getByText('5 in stock').first().waitFor()
 await p.locator('#accountGrid .buy-btn').first().click()
 // Another checkout takes two units while this modal is open.
 await p.fill('#units','5')
 stock=3
 await p.click('#placeOrderBtn')
 await p.locator('#checkoutItemPreviewContent .kstock').filter({hasText:'3 available'}).waitFor()
 assert.equal(await p.inputValue('#units'),'5')
 assert.equal(await p.getAttribute('#units','max'),'3')
 assert(await p.isDisabled('#placeOrderBtn'))
 assert.equal(stock,3)
 assert.equal(gem,38)
 await shot('conflict')
 await p.fill('#units','2')
 await shot('checkout')
 await p.click('#placeOrderBtn')
 await p.locator('#releaseTest').waitFor()
 assert.equal(stock,1)
 await p.locator('#checkoutItemPreviewContent .kstock').filter({hasText:'1 available'}).waitFor()
 await shot('hold')
 await p.click('#reportTest')
 await p.getByText(/Payment reported/).waitFor()
 assert(await p.isHidden('#reportTest'))
 await p.click('#releaseTest')
 await p.getByText('cancelled · 3 available',{exact:true}).waitFor()
 assert.equal(stock,3)
 assert.deepEqual(alerts,['Stock changed. Check the updated quantity before trying again.'])
 assert.deepEqual(errors,[])
 console.log('Isolated admin upload, storefront, quantity, hold, cancel, responsive UI passed')
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
