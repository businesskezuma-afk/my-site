// The inventory Preview never connects the general Supabase client.
const SandboxStore=(()=>{
 const enabled=window.inventoryPreview===true&&!liveStore&&!window.kezSandbox
 const $=id=>document.getElementById(id)
 let pending,revision=0
 async function call(action,fields={}){
   if(!enabled)throw Error('Preview unavailable')
   const r=await fetch('/api/inventory',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(25000),
    headers:{'Content-Type':'application/json','X-Inventory-Preview':'1'},body:JSON.stringify({action,...fields})})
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
   const pass=$('labPass').value.trim()
   $('labPass').value=''
   return (await call('upload',{pass,image})).image
 }
 function admin(){
   const file=$('itemImageFile'),group=file.closest('.form-group')
   const panel=Activity.make('section','','kpanel')
   panel.id='labImage'
   const form=document.createElement('form'),code=document.createElement('input')
   code.type='password';code.id='labPass';code.required=true;code.autocomplete='off'
   code.placeholder='Temporary upload code';code.setAttribute('aria-label',code.placeholder)
   const save=Activity.make('button','Upload test image','btn primary'),info=Activity.make('p','')
   const img=document.createElement('img');img.hidden=true;img.alt='Published sandbox image'
   info.setAttribute('role','status')
   file.required=true
   $('detachImage').parentNode.remove()
   form.append(group,code,save,info,img)
   panel.append(Activity.make('h2','Test product image'),Activity.make('p','LAB-ITEM · Public sandbox only. Use a non-sensitive image. Transparent areas get a dark background. No other admin permissions.'),form)
   const box=document.querySelector('#loginOverlay .login-box')
   box.replaceChildren(panel)
   box.style.cssText='width:min(94vw,500px);max-height:92dvh;overflow:auto;padding:16px'
   form.onsubmit=async e=>{
     e.preventDefault()
     if(save.disabled)return
     save.disabled=true;info.textContent='Preparing WebP…'
     try{
       const url=await StoreControls.upload(file.files[0])
       img.src=url
       await img.decode()
       img.hidden=false
       info.textContent='Saved to sandbox. Reload the storefront to see the image.'
       file.value=''
     }catch(err){info.textContent=err.message||'Upload unavailable'}
     finally{save.disabled=false}
   }
 }
 return {enabled,refresh,checkout,admin,upload,init}
})()
