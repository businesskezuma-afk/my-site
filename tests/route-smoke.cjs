const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict')
const routes=new Map(require('../vercel.json').rewrites.map(r=>[r.source,r.destination]))
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 try{
 for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})
 const page=await context.newPage()
 await context.route('**/*',route=>{
 const u=new URL(route.request().url())
 if(u.hostname!=='test.invalid')return route.abort()
 if(u.pathname==='/api/browser-config')return route.fulfill({json:{}})
 const file='out'+(routes.get(u.pathname)|| (u.pathname==='/'?'/index.html':u.pathname))
 return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''})
 })
 await page.goto('https://test.invalid/')
 await page.locator('img[src*="kezuma.webp"]').first().waitFor({timeout:5000})
 assert(await page.locator('img[src*="kezuma.webp"]').first().evaluate(i=>i.naturalWidth>0))
 assert(await page.locator('.hero-cta').isVisible())
 assert((await page.locator('meta[property="og:image"]').getAttribute('content')).endsWith('/kezuma-preview.jpg'))
 for(const slug of ['admin','admin-chat','reviews','vouch','recovery']){
 assert.equal(routes.get('/'+slug),'/'+slug+'.html')
 for(const ext of ['','.html']){
 const tab=await context.newPage()
 const resp=await tab.goto('https://test.invalid/'+slug+ext)
 assert.equal(resp.status(),200)
 assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+width)
 await tab.close()
 }
 }
 console.log(width,'PASS')
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
