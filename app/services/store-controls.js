import {read,set,registered} from './fields.js'
import {prepareImage} from './image.js'
// Only public storefront values belong here. The database enforces permissions and checkout rules.
export function createStoreControls(services){

 const defaults={warning:3,minutes:15}
 const names=['notice','contact','gcash','bank','warning','minutes']
 let version
 function render(cfg){
   if(!Number.isSafeInteger(cfg?.revision))throw Error('Invalid store settings')
   if(registered('storeOptions')){
     version=cfg.revision
     for(const key of names){
       const field='cfg-'+key
       if(['gcash','bank'].includes(key))set(field,'checked',cfg[key])
       else set(field,'value',cfg[key])
     }
     for(const [name,id] of [['warning','stockWarning'],['minutes','stockTTL']]){
       if(!read('itemId').value&&!read(id).custom)set(id,'value',cfg[name])
       defaults[name]=cfg[name]
     }
     set('storeFields','disabled',false)
     return
   }
   set('tickerText','text',cfg.notice)
   set('storeNotice','hidden',!cfg.notice)
   if(/^[a-zA-Z0-9.]{3,64}$/.test(cfg.contact))set('contactLink','href','https://www.facebook.com/'+cfg.contact)
   const options=[cfg.gcash&&'GCash',cfg.bank&&'MariBank'].filter(Boolean)
   set('payments','options',options)
   set('gcashBadge','hidden',!cfg.gcash)
   set('bankBadge','hidden',!cfg.bank)
   const id='orderPaymentMethod'
   if(!options.includes(read(id).value))set(id,'value',options[0]||'')
   set(id,'resetValues',{value:options[0]||''})
   set('paymentHelp','text','Accepted methods: '+options.join(' and ')+'.')
 }
 async function load(){
   const status='cfgStatus'
   if(registered('cfgStatus'))set(status,'text','Loading settings…')
   try{
     const {data,error}=await services.supabaseClient.rpc('kez_controls')
     if(error)throw error
     render(data)
     if(registered('cfgStatus'))set(status,'text','Current revision '+version)
   }catch{
     if(registered('cfgStatus'))set(status,'text','Settings unavailable. Check staff access and migration.')
     else if(services.storeConfigured)set('tickerText','text','Unable to refresh store settings. Confirm payment details with support.')
   }
 }
 async function save(event){
   event.preventDefault()
   const status='cfgStatus',args={expected:version}
   for(const key of names){
     const field='cfg-'+key
     args[key]=['gcash','bank'].includes(key)?read(field).checked:['warning','minutes'].includes(key)?Number(read(field).value||NaN):read(field).value.trim()
   }
   if(!args.bank&&!args.gcash){set(status,'text','Keep at least one payment method enabled.');return}
   if(!confirm('Apply these storefront settings to new checkouts? Existing orders keep their original payment method.'))return
   set('storeFields','disabled',true)
   set(status,'text','Saving…')
   try{
     const {data,error}=await services.supabaseClient.rpc('kez_save_controls',args)
     if(error)throw error
     render(data)
     set(status,'text','Saved revision '+version)
   }catch{set(status,'text','Could not save. Reload settings to check for a newer revision.')}
   finally{set('storeFields','disabled',false)}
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
