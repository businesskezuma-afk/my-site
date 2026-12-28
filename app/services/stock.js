export function createStock(services){
 const el=id=>document.getElementById(id)
 let rows=new Map(),busy=false
 const item=a=>String(a?.listing_type||'').trim().toLowerCase()==='item'
 const get=a=>rows.get(String(a.id))
 const can=a=>!item(a)||get(a)?.available>0
 function status(a){
   const b=get(a)
   return {tone:!b?.available?'out':b.low?'low':'',
     text:!b?'Stock unconfirmed':!b.available?'Out of stock':b.low?'Only '+b.available+' left':b.available+' in stock'}
 }
 function update(){
   const a=services.selectedCheckoutItem,b=get(a),n=el('units').valueAsNumber
   el('units').max=b?.available||0
   const valid=b&&Number.isInteger(n)&&n>0&&n<=b.available
   el('placeOrderBtn').disabled=!valid||busy
   el('qtySummary').textContent=valid?b.available+' available · '+(b.minutes===0.75?'45 sec':b.minutes+' min')+' reservation · Subtotal / Total ₱'+(n*a.unitPrice).toFixed(2):'Choose a whole quantity up to '+(b?.available||0)
   el('checkoutItemPrice').textContent=valid?services.formatPrice(n*a.unitPrice):'Unavailable'
   return valid
 }
 async function refresh(){
   const {data}=await services.supabaseClient.rpc('kez_stock')
   rows=new Map((Array.isArray(data)?data:[]).map(r=>[String(r.product),r]))
   if(item(services.selectedCheckoutItem)&&el('checkoutModal').style.display==='flex')update()
 }
 function open(a){
   el('quantityBox').hidden=!item(a)
   el('holdReceipt').textContent=''
   el('placeOrderBtn').disabled=busy
   if(item(a)){
     el('qtyName').textContent=a.account||a.id
     el('qtyDesc').textContent=a.product_description||''
     el('units').value=1
     update()
   }
 }
 function step(n){const u=el('units');u.value=Math.max(1,Math.min(+u.max,(+u.value||1)+n));update()}
 async function copy(btn,code){
   try{await navigator.clipboard.writeText(code);btn.textContent='Copied'}catch{btn.textContent='Select code to copy'}
 }
 function history(card,o){
   if(o.quantity)card.append(document.createTextNode(o.quantity+' × ₱'+o.unit_price+' · '+o.inventory_state+' · '+new Date(o.placed_at).toLocaleString()))
   const button=document.createElement('button')
   button.className='kbtn';button.textContent='Copy order code';button.onclick=()=>copy(button,o.order_id);card.append(button)
 }
 function sample(items){
   rows=new Map(items.map(({id,available})=>[id,{available,low:available<=2,minutes:0.75}]))
   const available=rows.get(services.selectedCheckoutItem?.id)?.available||0
   if(item(services.selectedCheckoutItem)&&el('checkoutModal').style.display==='flex'){
     const badge=document.querySelector('#checkoutItemPreviewContent .kstock')
     if(badge){
       badge.textContent=available+' available'
       badge.className='kstock '+(available===0?'out':available<=2?'low':'')
     }
     if(el('orderSuccessView').style.display!=='block')update()
   }
 }
 return {status,sample,can,step,open,update,item,refresh,copy,history,lock:v=>{busy=v}}
}
