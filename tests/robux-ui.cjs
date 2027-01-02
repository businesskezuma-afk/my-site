const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 try{
 for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:920},serviceWorkers:'block'})
 const page=await context.newPage()
 const packs=[100,200,300,400,500,600,700,800,900,1000,1500,2000,5000]
 const products=packs.map(n=>({game:'Robux Via Username',account:n+' Robux',listing_type:'Item',id:'RBX-USER-'+n,status:'Available',price:n*.55}))
 await context.routeWebSocket('**/*',s=>s.close())
 await context.route('**/*',route=>{
 const u=new URL(route.request().url())
 const json=value=>route.fulfill({json:value})
 if(u.hostname==='fixture.invalid'){
 if(u.pathname.endsWith('/accounts'))return json(products)
 if(u.pathname.endsWith('/kez_stock'))return json(products.map(a=>({product:a.id,available:a.id==='RBX-USER-200'?0:5,minutes:5})))
 if(u.pathname.endsWith('/kez_robux_stock'))return json([{product:products[0].id,available:2,ttl_ms:5000}])
 if(u.pathname.endsWith('/kez_controls'))return json({revision:1,gcash:true,bank:true})
 return json([])
 }
 if(u.hostname!=='test.invalid')return route.abort()
 if(u.pathname==='/api/browser-config')return json({kezSandbox:{url:'https://fixture.invalid',key:'test'}})
 const file='out'+(u.pathname==='/'?'/index.html':u.pathname)
 return fs.existsSync(file)?route.fulfill({path:file}):json({})
 })
 page.setDefaultTimeout(6500)
 await page.goto('https://test.invalid/')
 await page.locator('#countRobux').getByText('13',{exact:true}).waitFor()
 assert(await page.locator('img[src*="kezuma.webp"]').first().evaluate(i=>i.naturalWidth>0))
 assert(await page.locator('.hero-cta').isVisible())
 await page.locator('#countRobux').click()
 const active=page.locator('[data-value="RBX-USER-100"].buy-btn')
 assert(await active.isEnabled())
 assert(await page.locator('[data-value="RBX-USER-200"].buy-btn').isDisabled())
 assert(await page.locator('.account-card').filter({hasText:'RBX-USER-200'}).getByText('Out of stock').isVisible())
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await page.locator('#categoryButtonsContainer').evaluate(e=>e.scrollIntoView())
 await page.screenshot({path:'../Robux-'+width+'.png'})
 await active.click()
 await page.getByText(/Roblox username \(never/).waitFor()
 assert.equal(await page.locator('#units').getAttribute('max'),'2')
 await page.screenshot({path:'../Robux-checkout-'+width+'.png'})
 await page.waitForFunction(()=>document.querySelector('#placeOrderBtn')?.disabled&&document.querySelector('[data-value="RBX-USER-100"].buy-btn')?.disabled,null,{timeout:8500})
 console.log(width,'PASS')
 await context.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
