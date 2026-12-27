// The inventory Preview never connects the general Supabase client.
const SandboxStore=(()=>{
 const enabled=window.inventoryPreview===true&&!liveStore&&!window.kezSandbox
 const $=id=>document.getElementById(id)
 let pending,revision=0
 async function call(action,fields={}){
   if(!enabled)throw Error('Preview unavailable')
   const headers={'Content-Type':'application/json','X-Inventory-Preview':'1'}
   if(action==='upload')headers.Authorization='Bearer '+(await staff.auth.getSession()).data.session?.access_token
   const r=await fetch('/api/inventory',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(25000),
    headers,body:JSON.stringify({action,...fields})})
   const data=await r.json()
   if(!r.ok)throw Error(data.error||'Sandbox unavailable')
   return data
 }
 function init(){
   $('tickerText').textContent='Inventory sandbox · Test orders only · No payments or emails'
   document.body.classList.add('inventory-preview')
   $('tabFb').hidden=true
   $('tabFb').style.display='none'
   $('orderBuyerName').defaultValue='Preview buyer'
   $('orderContact').defaultValue='buyer@example.invalid'
   $('orderBuyerName').readOnly=$('orderContact').readOnly=true
   $('orderPaymentMethod').replaceChildren(new Option('Simulation only · No charge','test',true,true))
   $('placeOrderBtn').textContent='PLACE TEST ORDER'
   const note=document.querySelector('#orderSuccessView .order-instruction-box')
   note.textContent='Test order only. No payment or delivery. '
   const release=Activity.button('Cancel reservation',async()=>{if(pending)await refresh('cancel')})
   release.id='releaseTest'
   note.append(release)
   try{pending=JSON.parse(sessionStorage.getItem('inventory-hold'))}catch{}
   setInterval(()=>{if(pending&&!document.hidden)refresh().catch(()=>{})},5000)
 }
 async function refresh(action='stock'){
   const start=++revision,order=pending
   const result=await call(action,order?{request:order.request}:{})
   if(start!==revision)return
   const {image,available,state}=result
   Stock.sample(available)
   accounts=[{id:'LAB-ITEM',game:'Blox Fruits',listing_type:'Item',account:'Sandbox fruit',status:'Available',price:30,
     product_description:'Test item only. Your reservation lasts 45 seconds. No money will be collected.',image_url:image}]
   updateCategoryCounts();applyFilters();updateLiveClock()
   if(order&&result.code){
     const held=state==='held'
     $('holdReceipt').textContent=held?result.quantity+' units · ₱'+result.total+' · Held until '+new Date(result.expires).toLocaleTimeString():state+' · '+available+' available'
     $('releaseTest').hidden=!held
     $('tickerText').textContent='Inventory sandbox · '+result.code+' · '+state+' · '+available+' available · No charge'
     if(!held){pending=null;sessionStorage.removeItem('inventory-hold')}
   }else if(order){pending=null;sessionStorage.removeItem('inventory-hold')}
 }
 async function checkout(payload,request){
   if(payload.item!=='LAB-ITEM'||payload.payment!=='test')throw Error('Choose the sandbox item.')
   if(pending&&pending.request!==request){
     await refresh()
     if(pending)throw Error('Wait for your existing 45-second reservation to expire.')
   }
   const result=await call('checkout',{request,quantity:payload.quantity})
   if(result.state==='held'){
     pending={request}
     sessionStorage.setItem('inventory-hold',JSON.stringify(pending))
     $('releaseTest').hidden=false
     $('holdReceipt').setAttribute('role','status')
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
 function admin(create){
   staff=create('https://hbldnqkdsigpidachkps.supabase.co',window.labPublicKey,{auth:{
     storage:sessionStorage,storageKey:'inventory-lab-staff',detectSessionInUrl:false
   }})
   document.querySelector('#loginOverlay p').textContent='Inventory sandbox · Test staff only'
   const area=$('adminContent')
   for(const child of area.children){
     if(!child.contains($('addForm'))&&!child.contains($('inventoryTableBody')))child.style.setProperty('display','none','important')
   }
   $('inventory').style.display='none'
   $('itemType').value='Account'
   $('itemType').disabled=true
   const bar=Activity.make('div','Inventory sandbox · Test listings only · ','kpanel')
   bar.append(Activity.button('Sign out',logout))
   area.prepend(bar)
   return staff
 }
 async function manage(op,entry={},original=null){
   const {data,error}=await staff.rpc('kez_lab_staff',{op,entry,original})
   if(error)throw Error('Sandbox staff request denied or invalid listing.')
   return data
 }
 return {enabled,refresh,checkout,admin,upload,init,manage}
})()
