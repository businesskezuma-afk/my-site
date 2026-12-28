// The inventory Preview never connects the general Supabase client.
export function createSandboxStore(services){
 const enabled=services.config.inventoryPreview===true&&!services.liveStore&&!services.config.kezSandbox
 const $=id=>document.getElementById(id)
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
   const release=services.Activity.button('Cancel reservation',async()=>{if(pending)await refresh('cancel')})
   release.id='releaseTest'
   const report=services.Activity.button('Report simulated payment',async()=>{if(pending)await refresh('report')})
   report.id='reportTest'
   note.append(report,release)
   try{pending=JSON.parse(sessionStorage.getItem('inventory-hold'))}catch{}
   setInterval(()=>{if(pending&&!document.hidden)refresh().catch(()=>{})},5000)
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
     $('reportTest').hidden=state!=='held'
     $('holdReceipt').textContent=held?(state==='submitted'?'Payment reported · ':'')+result.quantity+' units · ₱'+result.total+' · Held until '+new Date(result.expires).toLocaleTimeString():state+' · '+available+' available'
     $('releaseTest').hidden=!held
     $('tickerText').textContent='Inventory sandbox · '+result.code+' · '+state+' · '+available+' available · No charge'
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
     $('reportTest').hidden=false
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
 let staff,staffBar
 function quantityPanel(bar){
   const panel=services.Activity.make('section','','kpanel')
   const picker=document.createElement('select')
   picker.setAttribute('aria-label','Inventory item')
   picker.className='form-control'
   picker.onchange=()=>sync(false)
   const label=services.Activity.make('label','Total unsold units ')
   const input=document.createElement('input')
   Object.assign(input,{type:'number',min:'0',max:'1000000',step:'1',required:true,className:'form-control'})
   label.append(input)
   const summary=services.Activity.make('p','Loading stock…'),note=services.Activity.make('p','')
   note.setAttribute('role','status')
   let expected=null,busy=false
   const save=services.Activity.button('Save stock',()=>sync(true))
   const reload=services.Activity.button('Refresh stock',()=>sync(false))
   async function sync(write,preserve=false){
     if(busy||write&&(!input.reportValidity()||expected===null))return
     const draft=preserve&&expected!==null&&input.value!==String(expected)
     busy=true
     picker.disabled=input.disabled=save.disabled=reload.disabled=true
     note.textContent=write?'Saving…':'Refreshing…'
     try{
       const {data,error}=await staff.rpc('kez_lab_catalog',write?{action:'save',sku_id:picker.value,qty:input.valueAsNumber,expected}:{action:'admin'})
       if(error||!data)throw Error()
       if(!picker.options.length)for(const i of data.items)picker.add(new Option(i.title+' · '+i.id,i.id))
       const row=data.items.find(i=>i.id===picker.value)
       if(!draft){expected=row.units;input.value=String(expected)}
       summary.textContent=row.units+' total · '+row.reserved+' reserved · '+row.available+' available'
       note.textContent=data.problem||(draft?'Stock refreshed. Unsaved edit retained.':write?'Stock saved.':'Stock refreshed.')
     }catch{
       expected=null
       summary.textContent='Stock unavailable'
       note.textContent='Refresh stock and check your staff session.'
     }finally{
       busy=false
       input.disabled=save.disabled=expected===null
       picker.disabled=reload.disabled=false
     }
   }
   panel.append(services.Activity.make('h2','Item stock'),picker,summary,label,save,reload,note,
     services.Activity.make('small','Total includes reservations. Refresh after 45 seconds to check expired holds.'))
   const queue=services.Activity.make('div',''),status=services.Activity.make('p','')
   status.setAttribute('role','status')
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
     queue.replaceChildren()
     status.textContent='Checking reservations…'
     try{
       if(order){
         const result=await staff.rpc('kez_lab_catalog',{action,sku_id:order.sku,rid_in:order.id})
         if(result.error)status.textContent=await explainConflict(order,action)
         else if(result.data==='already_verified')status.textContent='Already verified · '+orderCode(order.id)+' · No additional stock deducted.'
         else status.textContent='Simulation · '+result.data+' · '+order.sku+' · '+order.qty+' units'
       }
       await sync(false,true)
       const {data,error}=await staff.rpc('kez_lab_catalog',{action:'queue'})
       if(error||!Array.isArray(data))throw Error()
       if(!order)status.textContent=data.length+' active reservations'
       for(const row of data){
         const code=orderCode(row.id)
         const box=services.Activity.make('div','','kpanel')
         box.append(services.Activity.make('p',code+' · '+row.sku+' · '+row.qty+' units · ₱'+row.total))
         if(row.reported)box.append(services.Activity.button('Verify simulated payment',()=>payments('verify',row)))
         else box.append(services.Activity.make('p','Waiting for payment report'))
         box.append(services.Activity.button('Cancel test order',()=>payments('reject',row)))
         queue.append(box)
       }
     }catch{status.textContent='Could not refresh payment details. Check your staff session and refresh orders.'}
     finally{working=false}
   }
   panel.append(services.Activity.make('h2','Simulated payments'),services.Activity.button('Refresh test orders',()=>payments()),status,queue)
   bar.after(panel)
   sync(false)
 }
 function admin(create){
   staff=create('https://hbldnqkdsigpidachkps.supabase.co',services.config.labPublicKey,{auth:{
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
   const bar=services.Activity.make('div','Inventory sandbox · Test listings only · ','kpanel')
   if(services.config.labSupport)bar.append(services.Activity.button('Staff chat',()=>location.assign('admin-chat.html')))
   bar.append(services.Activity.button('Sign out',services.logout))
   area.prepend(bar)
   staffBar=bar
   return staff
 }
 async function manage(op,entry={},original=null){
   const {data,error}=await staff.rpc('kez_lab_staff',{op,entry,original})
   if(error)throw Error('Sandbox staff request denied or invalid listing.')
   return data
 }
 return {enabled,refresh,checkout,admin,upload,init,manage,showStock:()=>quantityPanel(staffBar)}
}
