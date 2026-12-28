export function createInventory(services){
 const el=id=>document.getElementById(id)
 let balances=new Map(),products=[],expected=null
 const isItem=()=>el('itemType').value==='Item'
 function form(item){
   const b=balances.get(String(item?.id))
   expected=b?.total??null
   el('stockCount').value=b?.total??''
   el('stockWarning').value=b?.threshold??services.StoreControls.defaults.warning
   el('stockTTL').value=b?.minutes??services.StoreControls.defaults.minutes
   el('stockReason').value=''
   el('stockActive').checked=!item||item.status==='Available'
   el('stockDesc').value=item?.product_description||''
   el('stockCount').min=b?.held||0
   el('itemId').readOnly=!!b
   toggle()
 }
 function toggle(){
   el('stockEditor').hidden=!isItem()
   el('stockEditor').disabled=!isItem()
   el('itemAccount').required=isItem()
   el('stockNote').textContent='Enter total unsold units including '+el('stockCount').min+' reserved. Available units exclude reservations.'
 }
 async function save(listing,editing){
   const p=listing.id
   if(editing&&p!==editing)throw Error('Keep the original product ID.')
   listing.status=el('stockActive').checked?'Available':'Hidden'
   listing.product_description=el('stockDesc').value.trim()||null
   const {error}=await services.supabaseClient.rpc('kez_save_item',{listing,editing:!!editing,
     desired:el('stockCount').valueAsNumber,warning:el('stockWarning').valueAsNumber,
     ttl:el('stockTTL').valueAsNumber,expected,reason:el('stockReason').value})
   if(error)throw error
 }
 function node(tag,text,cls=''){
   const n=document.createElement(tag);n.textContent=text;n.className=cls;return n
 }
 function control(text,run){
   const n=node('button',text,'kbtn');n.type='button'
   n.onclick=async()=>{n.disabled=true;try{await run()}catch{alert('Could not complete action. Refresh and check permissions.')}finally{n.disabled=false}}
   return n
 }
 async function history(p){
   const {data,error}=await services.supabaseClient.rpc('kez_stock_admin',{p})
   if(error)throw error
   const list=el('moves');list.replaceChildren(node('h3','History · '+p))
   for(const m of data)list.append(node('p',[new Date(m.at_time).toLocaleString(),m.kind,m.units+' units',m.before_total+' → '+m.after_total,'Held '+m.before_held+' → '+m.after_held,m.code,m.reason,m.actor].filter(Boolean).join(' · ')))
   list.scrollIntoView({block:'nearest'})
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
   const list=el('stockList'),q=el('stockSearch').value.toLowerCase()
   list.replaceChildren()
   let available=0,held=0,low=0,out=0
   for(const item of products){
     const p=String(item.id),b=balances.get(p),n=b?b.total-b.held:0
     if(b){held+=b.held;if(item.status==='Available'){available+=n;if(!n)out++;else if(n<=b.threshold)low++}}
     const level=item.status!=='Available'?'Disabled':!b?'Initialize':!n?'Sold out':n<=b.threshold?'Low':'Available'
     if(el('stockGame').value&&el('stockGame').value!==item.game||el('stockLevel').value&&el('stockLevel').value!==level)continue
     if(![item.game,p,item.account].join(' ').toLowerCase().includes(q))continue
     const row=node('div','','kline')
     row.append(node('strong',p+' · '+item.game+' · '+(item.account||'')),
       node('span',item.status!=='Available'?'Disabled':!b?'Initialize':!n?'Sold out':n<=b.threshold?n+' left':n+' available','kstock '+(!n?'out':n<=b.threshold?'low':'')),
       node('span',b?b.held+' held / '+b.total+' unsold':''),
       control('Edit',()=>services.editItem(item)))
     if(b)row.append(control('Restock',()=>restock(p,b)),control('History',()=>history(p)))
     list.append(row)
   }
   if(!list.children.length)list.textContent='No matching Items.'
   el('stockTotals').textContent=available+' available · '+held+' reserved · '+low+' low · '+out+' sold out'
 }
 async function load(data){
   products=data.filter(i=>String(i.listing_type).trim().toLowerCase()==='item')
   const games=el('stockGame'),choice=games.value
   games.replaceChildren(new Option('All games',''),...[...new Set(products.map(p=>p.game).filter(Boolean))].sort().map(g=>new Option(g,g)))
   if([...games.options].some(o=>o.value===choice))games.value=choice
   const {data:rows,error}=await services.supabaseClient.rpc('kez_stock_admin',{p:null})
   balances=new Map((rows||[]).map(b=>[b.product,b]))
   if(error){el('stockList').textContent='Inventory unavailable. Check the stock migration and staff permissions.';return}
   render()
 }
 function order(target,o){
   if(!o.quantity)return
   target.append(node('p',o.quantity+' × ₱'+o.unit_price+' · '+o.inventory_state+(o.inventory_state==='held'?' until '+new Date(o.reserved_until).toLocaleString():'')))
   if(o.inventory_state==='sold'&&o.status==='Completed')target.append(control('Return stock',async()=>{
     const reason=prompt('Confirm authorized return of all units. Enter the reason.')
     if(!reason?.trim()||!confirm('Restock '+o.quantity+' units? This does not issue a payment refund.'))return
     const {error}=await services.supabaseClient.rpc('kez_stock_return',{code:o.order_id,reason})
     if(error)throw error
     await services.loadOrdersAdmin();await services.loadInventoryAdmin()
   }))
 }
 return {load,form,toggle,render,save,isItem,order}
}
