const Operations=(()=>{
 const $=id=>document.getElementById(id)
 const {rpc,make,button,timeline}=Activity
 let started=false
 function init(){
   if(!started){
     started=true
     Activity.start(true)
     const sections=[['storeControls','Shop controls'],['delivery','Email'],['orders','Orders'],['products','Product editor'],['moderation','Reviews'],['catalog','Inventory']]
     const cards=document.querySelectorAll('#adminContent > .card')
     const bar=$('opsNav')
     for(const [i,[id,title]] of sections.entries()){
       if(!cards[i])continue
       cards[i].id=id
       const a=make('a',title);a.href='#'+id;bar.append(a)
     }
     for(const a of bar.querySelectorAll('a'))a.onclick=()=>{$('trail').textContent=a.textContent;bar.classList.remove('expanded')}
     $('inventoryTableBody').closest('table').parentElement.before(search('Find product by game, title or ID',v=>{
       for(const r of $('inventoryTableBody').rows)r.hidden=!r.textContent.toLowerCase().includes(v)&&!String(r.dataset.title||'').toLowerCase().includes(v)
     }))
   }
 }
 function search(name,fn){
   const el=make('input','','form-control');el.type='search';el.placeholder=name;el.setAttribute('aria-label',name)
   el.oninput=()=>fn(el.value.toLowerCase().trim())
   return el
 }
 async function metrics(){
   const stats=$('opsStats'),chart=$('opsChart')
   try{
     const m=await rpc('store_metrics')
     if(!Number.isInteger(m?.orders))throw Error()
     stats.replaceChildren();chart.replaceChildren()
     for(const [label,val] of [['Orders',m.orders],['Pending',m.pending],['Completed',m.completed],['Cancelled',m.cancelled],
       ['Verified sales','₱'+Number(m.revenue).toLocaleString('en-PH')],['Customers',m.customers],['Awaiting reply',m.support],['Products',m.products],['Available listings',m.available],['Unsold units',m.units],['Low stock',m.low],['Sold out',m.sold_out]]){
       const item=make('div','');item.append(make('strong',val),make('span',label));stats.append(item)
     }
     const max=Math.max(...m.trend.map(x=>x.orders),1)
     if(!m.trend.length)chart.textContent='No new orders in the last seven days.'
     for(const d of m.trend){
       const bar=make('progress','');bar.max=max;bar.value=d.orders
       const line=make('label',d.day+' ');line.append(bar,document.createTextNode(' '+d.orders+' orders · ₱'+Number(d.sales).toLocaleString('en-PH')));chart.append(line)
     }
   }catch{stats.textContent='Statistics unavailable. Check staff access and database migrations.';chart.replaceChildren()}
 }
 async function customers(event){
   event.preventDefault()
   const list=$('customerResults'),q=$('customerQuery').value.trim()
   if(q.length<2)return
   list.textContent='Searching…'
   try{
     const rows=await rpc('customers',{q})
     if($('customerQuery').value.trim()!==q)return
     list.replaceChildren()
     if(!rows.length)list.textContent='No matching customers.'
     for(const c of rows){
       const row=make('article','','notice')
       row.append(make('strong',c.name||'Customer'),make('span',c.email),make('span',c.status+' · '+c.conversations+' support conversations'))
       for(const code of c.orders||[])row.append(button(code,()=>{$('orderSearchInput').value=code;$('orderFilter').value='';$('paymentFilter').value='';filterOrdersAdmin();$('orders').scrollIntoView()}))
       list.append(row)
     }
   }catch{list.textContent='Customer search unavailable.'}
 }
 function order(row,o){
   const details=make('details',''),note=make('textarea','')
   note.maxLength=2000;note.setAttribute('aria-label','Internal staff note')
   const save=button('Save note',async()=>{await rpc('notes',{code:o.order_id,note:note.value});info.textContent='Saved'})
   const info=make('span','')
   details.append(make('summary','Staff note'),note,save,info)
   details.ontoggle=async()=>{
     if(!details.open||note.dataset.loaded)return
     note.disabled=save.disabled=true
     try{
       note.value=await rpc('notes',{code:o.order_id})||''
       note.dataset.loaded='yes';note.disabled=save.disabled=false
     }catch{info.textContent='Note unavailable'}
   }
   row.cells[0].append(timeline(o),details)
 }
 function reviews(rows){
   const table=$('vouchesTableBody');table.replaceChildren()
   const status=$('reviewState').value,query=$('reviewSearch').value.trim().toLowerCase()
   for(const v of rows){
     const state=v.archived_at?'Archived':v.status
     if(status&&state!==status||![v.game,v.customer_name,v.feedback].join(' ').toLowerCase().includes(query))continue
     const row=table.insertRow()
     for(const label of [v.date_added,v.customer_name,v.game,v.rating? v.rating+' ★':'Unrated',v.feedback,state])row.insertCell().textContent=label||'—'
     const cell=row.insertCell()
     function action(title,decision){
       cell.append(button(title,async()=>{
         let detail=''
         if(decision==='respond')detail=prompt('Public store reply',v.staff_response||'')
         else if(['archive','reject','hide-image','show-image'].includes(decision))detail=prompt('Moderation reason (spam, privacy or policy). Preserve legitimate criticism.')
         if(detail===null||!confirm(title+' this review?'))return
         await rpc('moderate',{review:String(v.id),decision,detail})
         await loadVouchesAdmin()
       }))
     }
     if(v.archived_at)action('Restore','restore')
     else{
       if(state==='Pending'){action('Approve','approve');action('Reject','reject')}
       else action('Archive','archive')
       action('Reply','respond')
       if(v.image_url){
         try{
           const url=new URL(v.image_url)
           if(url.origin===new URL(supabaseClient.supabaseUrl).origin&&url.pathname.startsWith('/storage/v1/object/public/images/')){
             const link=make('a','Inspect proof','kbtn');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';cell.append(link)
             if(v.proof_hidden)action('Publish redacted proof','show-image')
           }
         }catch{}
         if(!v.proof_hidden)action('Hide image','hide-image')
       }
     }
   }
   if(!table.rows.length){const cell=table.insertRow().insertCell();cell.colSpan=7;cell.textContent='No matching reviews.'}
 }
 return {init,metrics,customers,reviews,order}
})()
