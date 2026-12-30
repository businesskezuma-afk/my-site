const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
 for(const width of [390,1366]){
 const p=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'})
 p.setDefaultTimeout(5000)
 const user={id:'test',email:'test@example.invalid',email_confirmed_at:new Date().toISOString(),app_metadata:{store_admin:true},factors:['Primary','Backup'].map(id=>({id,friendly_name:id,status:'verified',factor_type:'totp'}))}
 let dialogs=0
 p.on("dialog",async d=>{dialogs++;await d.dismiss()})
 let challenges=0,paused=false,selected=''
 await p.route('**/*',r=>{
 const {pathname:path,hostname}=new URL(r.request().url())
 if(hostname==='local.invalid'){
 if(path==='/api/browser-config')return r.fulfill(paused?{status:503,headers:{'x-kez-maintenance':'1'},json:{}}:{json:{inventoryPreview:false,kezSandbox:{url:'https://mock.invalid',key:'test'}}})
 if(/^\/(admin\.html|_next\/static\/[\w./-]+)$/.test(path)&&!path.includes('..'))return r.fulfill({path:'out'+path})
 }
 if(hostname==='mock.invalid'){
 if(path.endsWith('/token'))return r.fulfill({json:{user,access_token:'a.b.c',refresh_token:'mock',expires_in:3600,token_type:'bearer'}})
 if(path.endsWith('/user'))return r.fulfill({json:user})
 if(path.endsWith('/challenge')){selected=path;challenges++}
 }
 return r.fulfill({status:400,json:{message:'mock'}})
 })
 await p.goto('https://local.invalid/admin.html')
 await p.fill('#adminEmail',user.email)
 await p.fill('#adminPassword','mock-only')
 await p.click('#loginBtn')
 await p.fill('#staffCode','123456')
 await p.selectOption('#staffFactor','Backup')
 assert.equal(await p.inputValue('#staffCode'),'')
 await p.selectOption('#staffFactor','Primary')
 await p.selectOption('#staffFactor','Backup')
 assert.equal(await p.inputValue('#staffFactor'),'Backup')
 if(process.env.DRILL_SHOTS)await p.screenshot({path:process.env.DRILL_SHOTS+'/mfa-'+width+'.png'})
 await p.fill('#staffCode','654321')
 await p.click('#verifyStaff')
 await p.waitForFunction(()=>document.querySelector('#staffNotice').textContent.includes('failed'))
 assert.match(selected,/Backup\/challenge$/)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 console.log(width,'backup selected and challenged')
 paused=true
 await p.fill('#staffCode','123456')
 await p.click('#verifyStaff')
 await p.getByText('Scheduled maintenance').waitFor()
 if(process.env.DRILL_SHOTS)await p.screenshot({path:process.env.DRILL_SHOTS+'/pause-'+width+'.png'})
 assert.equal(challenges,1)
 paused=false
 await p.evaluate(()=>window.dispatchEvent(new Event('online')))
 await p.getByRole('button',{name:'Check again'}).click()
 await p.waitForSelector('#loginBtn')
 assert.equal(challenges,1)
 paused=true
 await p.fill('#adminEmail',user.email)
 await p.fill('#adminPassword','mock-only')
 await p.click('#loginBtn')
 await p.getByText(/Blocked requests will not be sent/).waitFor()
 assert.equal(dialogs,0)
 console.log(width,'paused and reopened, no login alert')
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
