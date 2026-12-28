import {prepareImage} from './image.js'
// Only public storefront values belong here. The database enforces permissions and checkout rules.
export function createStoreControls(services){
 const el=id=>document.getElementById(id)
 const defaults={warning:3,minutes:15}
 const names=['notice','contact','gcash','bank','warning','minutes']
 let version
 function render(cfg){
   if(!Number.isSafeInteger(cfg?.revision))throw Error('Invalid store settings')
   if(el('storeOptions')){
     version=cfg.revision
     for(const key of names){
       const field=el('cfg-'+key)
       if(field.type==='checkbox')field.checked=cfg[key]
       else field.value=cfg[key]
     }
     for(const [name,id] of [['warning','stockWarning'],['minutes','stockTTL']]){
       const field=el(id)
       if(!el('itemId').value&&!field.dataset.custom)field.value=cfg[name]
       defaults[name]=cfg[name]
       field.oninput=()=>field.dataset.custom='1'
     }
     el('storeFields').disabled=false
     return
   }
   const ticker=el('tickerText')
   ticker.textContent=cfg.notice
   ticker.parentElement.hidden=!cfg.notice
   if(/^[a-zA-Z0-9.]{3,64}$/.test(cfg.contact))for(const link of document.querySelectorAll('[data-store-contact]')){
     link.href='https://www.facebook.com/'+cfg.contact
   }
   const method=el('orderPaymentMethod')
   for(const [name,allowed,cls] of [['GCash',cfg.gcash,'gcash'],['MariBank',cfg.bank,'maribank']]){
     const option=Array.from(method.options).find(o=>o.value===name)
     option.disabled=option.hidden=!allowed
     document.querySelector('.pay-badge.'+cls).hidden=!allowed
   }
   const options=Array.from(method.options).filter(o=>!o.disabled)
   if(method.selectedOptions[0]?.disabled)method.value=options[0]?.value||''
   el('paymentHelp').textContent='Accepted methods: '+options.map(o=>o.value).join(' and ')+'.'
 }
 async function load(){
   const status=el('cfgStatus')
   if(status)status.textContent='Loading settings…'
   try{
     const {data,error}=await services.supabaseClient.rpc('kez_controls')
     if(error)throw error
     render(data)
     if(status)status.textContent='Current revision '+version
   }catch{
     if(status)status.textContent='Settings unavailable. Check staff access and migration.'
     else if(services.storeConfigured)el('tickerText').textContent='Unable to refresh store settings. Confirm payment details with support.'
   }
 }
 async function save(event){
   event.preventDefault()
   const status=el('cfgStatus'),args={expected:version}
   for(const key of names){
     const field=el('cfg-'+key)
     args[key]=field.type==='checkbox'?field.checked:field.type==='number'?field.valueAsNumber:field.value.trim()
   }
   if(!args.bank&&!args.gcash){status.textContent='Keep at least one payment method enabled.';return}
   if(!confirm('Apply these storefront settings to new checkouts? Existing orders keep their original payment method.'))return
   el('storeFields').disabled=true
   status.textContent='Saving…'
   try{
     const {data,error}=await services.supabaseClient.rpc('kez_save_controls',args)
     if(error)throw error
     render(data)
     status.textContent='Saved revision '+version
   }catch{status.textContent='Could not save. Reload settings to check for a newer revision.'}
   finally{el('storeFields').disabled=false}
 }
 function productURL(raw){
   if(!raw)return ''
   try{
     const u=new URL(raw)
     if(u.origin!==new URL(services.supabaseClient.supabaseUrl).origin||u.username||u.password||u.search||u.hash)return ''
     if(!/^\/storage\/v1\/object\/public\/(images\/|kez-products\/products\/)[\w%./-]+\.(png|jpe?g|webp)$/i.test(u.pathname))return ''
     if(/%2f|%5c|%25/i.test(u.pathname))return ''
     return u.href
   }catch{return ''}
 }
 const prepare=file=>prepareImage(file,services.SandboxStore.enabled)
 async function upload(file){
   const clean=await prepare(file)
   if(services.SandboxStore.enabled)return services.SandboxStore.upload(clean)
   const path='products/'+crypto.randomUUID()+'.webp'
   const bucket=services.supabaseClient.storage.from('kez-products')
   const {error}=await bucket.upload(path,clean,{contentType:'image/webp',upsert:false})
   if(error)throw Error('Product image upload failed. Check bucket and staff permissions.')
   const url=productURL(bucket.getPublicUrl(path).data.publicUrl)
   if(!url)throw Error('Image URL unavailable.')
   return url
 }
 return {defaults,load,save,prepare,productURL,upload}
}
