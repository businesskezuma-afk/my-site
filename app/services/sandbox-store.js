import {authTransport} from './auth-gate.mjs'
import {formatUnits} from './quantity.mjs'
import {read,patch,set} from './fields.js'
// The inventory Preview never connects the general Supabase client.
export function createSandboxStore(services){
 const enabled=services.config.inventoryPreview===true&&!services.liveStore&&!services.config.kezSandbox

 let pending,revision=0
 async function call(action,fields={}){
   if(!enabled)throw Error('Preview unavailable')
   const headers={'Content-Type':'application/json','X-Inventory-Preview':'1'}
   if(action==='upload')headers.Authorization='Bearer '+(await staff.auth.getSession()).data.session?.access_token
   const r=await fetch('/api/inventory',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(25000),
    headers,body:JSON.stringify({action,...fields})})
   const data=await r.json()
   if(action==='checkout'&&r.status===409){
     try{await refresh()}
     catch{throw Error('Stock changed. Reload to check availability before trying again.')}
     throw Error('Stock changed. Check the updated quantity before trying again.')
   }
   if(!r.ok)throw Error(data.error||'Sandbox unavailable')
   return data
 }
 function init(){
   set('tickerText','text','Inventory sandbox · Test orders only · No payments or emails')
   set('sandbox','enabled',true)
   patch('tabFb',{hidden:true,display:'none'})
   for(const [id,value] of [['orderBuyerName','Preview buyer'],['orderContact','buyer@example.invalid'],['orderPaymentMethod','test']]){
     patch(id,{value,readOnly:true,resetValues:{value}})
   }
   set('placeOrderBtn','text','PLACE TEST ORDER')
   try{pending=JSON.parse(sessionStorage.getItem('inventory-hold'))}catch{}
 }
 function checkPending(){
   if(pending&&!document.hidden)refresh().catch(()=>{})
 }
 async function refresh(action='stock'){
   const start=++revision,order=pending
   const result=await call(action,order?{request:order.request,item:order.item}:{})
   if(start!==revision)return
   const {image,available,state}=result
   services.Stock.sample(result.items)
   services.accounts=result.items.map(({id,title,price})=>({id,game:'Blox Fruits',listing_type:'Item',account:title,status:'Available',price,
     product_description:'Test item only. Your reservation lasts 45 seconds. No money will be collected.',image_url:id==='LAB-ITEM'?image:''}))
   services.updateCategoryCounts();services.applyFilters();services.updateLiveClock()
   if(order&&result.code){
     const held=state==='held'||state==='submitted'
     set('reportTest','hidden',state!=='held')
     set('holdReceipt','text',held?(state==='submitted'?'Payment reported · ':'')+formatUnits(result.quantity)+' · ₱'+result.total+' · Held until '+new Date(result.expires).toLocaleTimeString():state+' · '+available+' available')
     set('releaseTest','hidden',!held)
     set('tickerText','text','Inventory sandbox · '+result.code+' · '+state+' · '+available+' available · No charge')
     if(!held){pending=null;sessionStorage.removeItem('inventory-hold')}
   }else if(order){pending=null;sessionStorage.removeItem('inventory-hold')}
 }
 async function checkout(payload,request){
   if(!services.accounts.some(a=>a.id===payload.item)||payload.payment!=='test')throw Error('Choose the sandbox item.')
   if(pending&&pending.request!==request){
     await refresh()
     if(pending)throw Error('Wait for your existing 45-second reservation to expire.')
   }
   const result=await call('checkout',{request,item:payload.item,quantity:payload.quantity})
   if(result.state==='held'){
     pending={request,item:payload.item}
     sessionStorage.setItem('inventory-hold',JSON.stringify(pending))
     set('reportTest','hidden',false)
     set('releaseTest','hidden',false)
     set('holdReceipt','role','status')
   }
   return result
 }
 async function upload(blob){
   if(blob.size>524288)throw Error('Use a smaller test image. WebP limit is 512 KB.')
   const image=await new Promise((resolve,reject)=>{
     const reader=new FileReader()
     reader.onload=()=>resolve(reader.result.split(',')[1])
     reader.onerror=reject
     reader.readAsDataURL(blob)
   })
   return (await call('upload',{image})).image
 }
 let staff
 let expected=null,busy=false
 function selectItem(id){
   if(busy)return
   set('labStock','sku',id)
   sync(false)
 }
   async function sync(write,preserve=false){
     const {sku,value}=read('labStock')
     if(busy||write&&(expected===null||!value||!Number.isInteger(+value)||+value<0||+value>1000000))return
     const draft=preserve&&expected!==null&&value!==String(expected)
     busy=true
     patch('labStock',{busy,note:write?'Saving…':'Refreshing…'})
     try{
       const {data,error}=await staff.rpc('kez_lab_catalog',write?{action:'save',sku_id:sku,qty:+value,expected}:{action:'admin'})
       if(error||!data)throw Error()
       const row=sku?data.items.find(i=>i.id===sku):data.items[0]
       if(!draft)expected=row.units
       patch('labStock',{items:data.items,sku:row.id,value:draft?value:String(expected),
         summary:row.units+' total · '+row.reserved+' reserved · '+row.available+' available',
         note:data.problem||(draft?'Stock refreshed. Unsaved edit retained.':write?'Stock saved.':'Stock refreshed.')})
     }catch{
       expected=null
       patch('labStock',{summary:'Stock unavailable',note:'Refresh stock and check your staff session.'})
     }finally{
       busy=false
       patch('labStock',{busy,unavailable:expected===null})
     }
   }
   const orderCode=id=>'LAB-'+id.replaceAll('-','').slice(0,12).toUpperCase()
   async function explainConflict(order,action){
     const {data,error}=await staff.rpc('kez_lab_payment_status',{order_ref:order.id,item_ref:order.sku})
     const code=orderCode(order.id)
     if(!error){
       if(data==='verified')return code+(action==='reject'?' cannot be cancelled. Payment is already verified.':' already has a verified payment.')
       if(data==='cancelled')return code+' was already cancelled.'
       if(data==='expired')return code+' has expired. Check stock before placing a new order.'
     }
     return 'Could not confirm '+code+'. Refresh orders before retrying.'
   }
   let working=false
   async function payments(action='queue',order){
     if(working||busy)return
     working=true
     set('labStock','queue',[])
     set('labStatus','text','Checking reservations…')
     try{
       if(order){
         const result=await staff.rpc('kez_lab_catalog',{action,sku_id:order.sku,rid_in:order.id})
         if(result.error)set('labStatus','text',await explainConflict(order,action))
         else if(result.data==='already_verified')set('labStatus','text','Already verified · '+orderCode(order.id)+' · No additional stock deducted.')
         else set('labStatus','text','Simulation · '+result.data+' · '+order.sku+' · '+order.qty+' units')
       }
       await sync(false,true)
       const {data,error}=await staff.rpc('kez_lab_catalog',{action:'queue'})
       if(error||!Array.isArray(data))throw Error()
       if(!order)set('labStatus','text',data.length+' active reservations')
       set('labStock','queue',data)
     }catch{set('labStatus','text','Could not refresh payment details. Check your staff session and refresh orders.')}
     finally{working=false}
   }

 function admin(create){
   staff=create('https://hbldnqkdsigpidachkps.supabase.co',services.config.labPublicKey,{global:authTransport,auth:{
     storage:sessionStorage,storageKey:'inventory-lab-staff',detectSessionInUrl:false
   }})
   patch('sandbox',{enabled:true,chat:services.config.labSupport})
   patch('itemType',{value:'Account',disabled:true,resetValues:{value:'Account'}})
   set('inventory','display','none')
   return staff
 }
 async function manage(op,entry={},original=null){
   const {data,error}=await staff.rpc('kez_lab_staff',{op,entry,original})
   if(error)throw Error('Sandbox staff request denied or invalid listing.')
   return data
 }
 return {enabled,checkPending,refresh,checkout,admin,upload,init,manage,showStock:()=>{set('sandbox','authorized',true);sync(false)},payments,selectItem,sync,orderCode}
}
