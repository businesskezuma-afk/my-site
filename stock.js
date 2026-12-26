const Stock=(()=>{
 const el=id=>document.getElementById(id)
 let rows=new Map(),busy=false
 const item=a=>String(a?.listing_type||'').trim().toLowerCase()==='item'
 const get=a=>rows.get(String(a.id))
 const can=a=>!item(a)||get(a)?.available>0
 function badge(a){
   if(!item(a))return ''
   const b=get(a)
   return '<span class="kstock '+(!b?.available?'out':b.low?'low':'')+'">'+
     (!b?'Stock unconfirmed':!b.available?'Out of stock':b.low?'Only '+b.available+' left':b.available+' in stock')+'</span>'
 }
 function update(){
   const a=selectedCheckoutItem,b=get(a),n=el('units').valueAsNumber
   el('units').max=b?.available||0
   const valid=b&&Number.isInteger(n)&&n>0&&n<=b.available
   el('placeOrderBtn').disabled=!valid||busy
   el('qtySummary').textContent=valid?b.available+' available · '+b.minutes+' min reservation · Subtotal / Total ₱'+(n*a.unitPrice).toFixed(2):'Choose a whole quantity up to '+(b?.available||0)
   el('checkoutItemPrice').textContent=valid?formatPrice(n*a.unitPrice):'Unavailable'
   return valid
 }
 async function refresh(){
   const {data}=await supabaseClient.rpc('kez_stock')
   rows=new Map((Array.isArray(data)?data:[]).map(r=>[String(r.product),r]))
   if(item(selectedCheckoutItem)&&el('checkoutModal').style.display==='flex')update()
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
 function matches(a){
   return (!el('availableOnly').checked||can(a))&&(!el('minPHP').value||Number(a.price)>=+el('minPHP').value)&&(!el('maxPHP').value||Number(a.price)<=+el('maxPHP').value)
 }
 function reset(){
   for(const id of ['minPHP','maxPHP','searchInput'])el(id).value=''
   el('availableOnly').checked=false;el('sortSelect').value=currentSort='default'
   currentSearch='';currentCategory=currentTypeFilter='all';applyFilters()
 }
 async function copy(btn,code){
   try{await navigator.clipboard.writeText(code);btn.textContent='Copied'}catch{btn.textContent='Select code to copy'}
 }
 function history(card,o){
   if(o.quantity)card.append(document.createTextNode(o.quantity+' × ₱'+o.unit_price+' · '+o.inventory_state+' · '+new Date(o.placed_at).toLocaleString()))
   const button=document.createElement('button')
   button.className='kbtn';button.textContent='Copy order code';button.onclick=()=>copy(button,o.order_id);card.append(button)
 }
 return {can,badge,step,reset,open,update,item,refresh,matches,copy,history,lock:v=>{busy=v}}
})()
