import {read,patch,set} from './fields.js'
import {publishView} from './views'
export function createOperations(services){

 const {rpc}=services.Activity
 function init(){services.Activity.start(true)}
 async function metrics(){
   let detail
   try{
     detail=await rpc('store_metrics')
     if(!Number.isInteger(detail?.orders)||!Array.isArray(detail.trend))throw Error()
   }catch{detail={error:true}}
   publishView('metrics',detail)
 }
 async function customers(event){
   event.preventDefault()
   const list='customerResults',q=read('customerQuery').value.trim()
   if(q.length<2)return
   set(list,'text','Searching…')
   try{
     const rows=await rpc('customers',{q})
     if(read('customerQuery').value.trim()!==q)return
     set('customerResults','text',rows.length?undefined:'No matching customers.')
     set('customerData','rows',rows)
   }catch{set(list,'text','Customer search unavailable.')}
 }
 function findOrder(code){
   set('orderSearchInput','value',code)
   set('orderFilter','value','')
   set('paymentFilter','value','')
   services.filterOrdersAdmin()
   set('orders','scrollRequest',{block:'start'})
 }
 function reviews(rows){
   const status=read('reviewState').value,query=read('reviewSearch').value.trim().toLowerCase()
   patch('moderation',{error:false,rows:rows.filter(v=>
     (!status||status===(v.archived_at?'Archived':v.status))&&[v.game,v.customer_name,v.feedback].join(' ').toLowerCase().includes(query)
   )})
 }
 function proof(v){
   try{
     const url=new URL(v.image_url)
     if(url.origin===new URL(services.supabaseClient.supabaseUrl).origin&&url.pathname.startsWith('/storage/v1/object/public/images/'))return url.href
   }catch{}
 }
 async function moderate(v,title,decision){
         let detail=''
         if(decision==='respond')detail=prompt('Public store reply',v.staff_response||'')
         else if(['archive','reject','hide-image','show-image'].includes(decision))detail=prompt('Moderation reason (spam, privacy or policy). Preserve legitimate criticism.')
         if(detail===null||!confirm(title+' this review?'))return
         await rpc('moderate',{review:String(v.id),decision,detail})
         await services.loadVouchesAdmin()
 }
 return {init,metrics,customers,findOrder,reviews,proof,moderate}
}
