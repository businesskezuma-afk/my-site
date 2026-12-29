import {read,patch,set} from './fields.js'
export function createInventory(services){

 let balances=new Map(),products=[],expected=null
 const isItem=()=>read('itemType').value==='Item'
 function form(item){
   const b=balances.get(String(item?.id))
   expected=b?.total??null
   set('stockCount','value',b?.total??'')
   set('stockWarning','value',b?.threshold??services.StoreControls.defaults.warning)
   set('stockTTL','value',b?.minutes??services.StoreControls.defaults.minutes)
   set('stockReason','value','')
   set('stockActive','checked',!item||item.status==='Available')
   set('stockDesc','value',item?.product_description||'')
   set('stockCount','min',b?.held||0)
   set('itemId','readOnly',!!b)
   toggle()
 }
 function toggle(){
   set('stockEditor','hidden',!isItem())
   set('stockEditor','disabled',!isItem())
   set('itemAccount','required',isItem())
   set('stockNote','text','Enter total unsold units including '+read('stockCount').min+' reserved. Available units exclude reservations.')
 }
 async function save(listing,editing){
   const p=listing.id
   if(editing&&p!==editing)throw Error('Keep the original product ID.')
   listing.status=read('stockActive').checked?'Available':'Hidden'
   listing.product_description=read('stockDesc').value.trim()||null
   const {error}=await services.supabaseClient.rpc('kez_save_item',{listing,editing:!!editing,
     desired:Number(read('stockCount').value||NaN),warning:Number(read('stockWarning').value||NaN),
     ttl:Number(read('stockTTL').value||NaN),expected,reason:read('stockReason').value})
   if(error)throw error
 }

 async function history(p){
   const {data,error}=await services.supabaseClient.rpc('kez_stock_admin',{p})
   if(error)throw error
   patch('moves',{scrollRequest:{block:'nearest'}})
   set('stockData','history',{p,data})
 }
 async function restock(p,b){
   const qty=prompt('Units to add to '+p)
   if(!qty)return
   if(!/^[1-9][0-9]{0,6}$/.test(qty))return alert('Use a positive whole number.')
   const reason=prompt('Optional stock note','Restock')
   if(reason===null)return
   const {error}=await services.supabaseClient.rpc('kez_stock_edit',{p,expected:b.total,desired:b.total+Number(qty),warning:b.threshold,ttl:b.minutes,reason})
   if(error)throw error
   await services.loadInventoryAdmin()
 }
 function render(){
   const visible=[],q=read('stockSearch').value.toLowerCase()
   let available=0,held=0,low=0,out=0
   for(const item of products){
     const p=String(item.id),b=balances.get(p),n=b?b.total-b.held:0
     if(b){held+=b.held;if(item.status==='Available'){available+=n;if(!n)out++;else if(n<=b.threshold)low++}}
     const level=item.status!=='Available'?'Disabled':!b?'Initialize':!n?'Sold out':n<=b.threshold?'Low':'Available'
     if(read('stockGame').value&&read('stockGame').value!==item.game||read('stockLevel').value&&read('stockLevel').value!==level)continue
     if(![item.game,p,item.account].join(' ').toLowerCase().includes(q))continue
     visible.push({item,p,b,n,level})
   }
   set('stockData','visible',visible)
   set('stockTotals','text',available+' available · '+held+' reserved · '+low+' low · '+out+' sold out')
 }
 async function load(data){
   products=data.filter(i=>String(i.listing_type).trim().toLowerCase()==='item')
   const games=[...new Set(products.map(p=>p.game).filter(Boolean))].sort()
   set('stockData','games',games)
   if(!games.includes(read('stockGame').value))set('stockGame','value','')
   const {data:rows,error}=await services.supabaseClient.rpc('kez_stock_admin',{p:null})
   balances=new Map((rows||[]).map(b=>[b.product,b]))
   if(error){set('stockData','visible',null);set('stockList','text','Inventory unavailable. Check the stock migration and staff permissions.');return}
   set('stockList','text',undefined)
   render()
 }
 async function returnStock(o){
     const reason=prompt('Confirm authorized return of all units. Enter the reason.')
     if(!reason?.trim()||!confirm('Restock '+o.quantity+' units? This does not issue a payment refund.'))return
     const {error}=await services.supabaseClient.rpc('kez_stock_return',{code:o.order_id,reason})
     if(error)throw error
     await services.loadOrdersAdmin();await services.loadInventoryAdmin()
 }
 return {load,form,toggle,render,save,isItem,returnStock,restock,history}
}
