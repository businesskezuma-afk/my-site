import {read,set} from './fields.js'
import {isRobux} from './robux.mjs'
export function createStock(services){

 let rows=new Map(),busy=false,version=0
 const item=a=>String(a?.listing_type||'').trim().toLowerCase()==='item'
 const get=a=>{
   const row=rows.get(String(a.id))
   if(isRobux(a)&&row?.available!==0&&!(row?.deadline>Date.now()))return undefined
   return row
 }
 const can=a=>!item(a)||get(a)?.available>0
 function status(a){
   const b=get(a)
   return {tone:!b?.available?'out':b.low?'low':'',
     text:!b?'Stock unconfirmed':!b.available?'Out of stock':b.low?'Only '+b.available+' left':b.available+' in stock'}
 }
 function update(){
   const a=services.selectedCheckoutItem,b=get(a),n=Number(read('units').value||NaN)
   set('units','max',b?.available||0)
   const valid=b&&Number.isInteger(n)&&n>0&&n<=b.available
   set('placeOrderBtn','disabled',!valid||busy)
   set('qtySummary','text',valid?b.available+' available · '+(b.minutes===0.75?'45 sec':b.minutes+' min')+' reservation · Subtotal / Total ₱'+(n*a.unitPrice).toFixed(2):'Choose a whole quantity up to '+(b?.available||0))
   set('checkoutItemPrice','text',valid?services.formatPrice(n*a.unitPrice):'Unavailable')
   return valid
 }
 async function refresh(){
   const revision=++version
   const start=Date.now()
   const {data,error}=await services.supabaseClient.rpc('kez_stock')
   if(error||!Array.isArray(data))return false
   const next=new Map(data.map(r=>[String(r.product),r]))
   if(data.some(row=>String(row.product).startsWith('RBX-USER-'))){
     const quotes=await Promise.resolve(services.supabaseClient.rpc('kez_robux_stock')).catch(()=>null)
     if(!quotes?.error&&Array.isArray(quotes?.data))for(const q of quotes.data){
       const row=next.get(q.product)
       if(row&&q.ttl_ms>0&&q.ttl_ms<=300000){
         row.deadline=start+q.ttl_ms
         row.available=Math.min(row.available,q.available)
         row.low=row.available<=2
       }
     }
   }
   if(revision!==version)return false
   rows=next
   syncCheckout()
   return true
 }
 function syncCheckout(){
   const selected=services.selectedCheckoutItem
   if(item(selected)&&read('checkoutModal').display==='flex'){
     set('liveBadge','stock',status(selected))
     if(read('orderSuccessView').display!=='block')update()
   }
 }
 function expire(){
   let changed=false
   for(const row of rows.values()){
     if(row.deadline&&row.deadline<=Date.now()){
       delete row.deadline
       changed=true
     }
   }
   if(changed)syncCheckout()
   return changed
 }
 function open(a){
   set('liveBadge','stock',null)
   set('quantityBox','hidden',!item(a))
   set('holdReceipt','text','')
   set('placeOrderBtn','disabled',busy)
   if(item(a)){
     set('qtyName','text',a.account||a.id)
     set('qtyDesc','text',a.product_description||'')
     set('units','value',1)
     update()
   }
 }
 function step(n){set('units','value',Math.max(1,Math.min(+read('units').max,(+read('units').value||1)+n)));update()}

 function sample(items){
   rows=new Map(items.map(({id,available})=>[id,{available,low:available<=2,minutes:0.75}]))
   const available=rows.get(services.selectedCheckoutItem?.id)?.available||0
   if(item(services.selectedCheckoutItem)&&read('checkoutModal').display==='flex'){
     set('liveBadge','stock',{text:available+' available',tone:available===0?'out':available<=2?'low':''})
     if(read('orderSuccessView').display!=='block')update()
   }
 }
 return {status,sample,can,step,open,update,item,refresh,expire,lock:v=>{busy=v}}
}
