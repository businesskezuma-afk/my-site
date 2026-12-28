// No customer identifiers are accepted by these RPCs. Supabase determines the caller.
export function createActivity(services){
 const $=id=>document.getElementById(id)
 const time=v=>new Date(v).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'})
 function make(tag,label,cls=''){
   const n=document.createElement(tag);n.textContent=label;n.className=cls;return n
 }
 function button(label,fn){
   const b=make('button',label,'kbtn');b.type='button'
   b.onclick=async()=>{b.disabled=true;try{await fn(b)}catch{alert('Unable to finish. Check your session and try again.')}finally{b.disabled=false}}
   return b
 }
 async function rpc(op,params={}){
   const {data,error}=await services.supabaseClient.rpc('kez_'+op,params)
   if(error)throw error
   return data
 }
 let revision=0,timer,orders=[]
 function clear(){
   revision++;clearInterval(timer);orders=[]
   for(const id of ['inboxRows','orderCounts','verifiedEmail','inboxCount'])$(id)?.replaceChildren()
   for(const id of ['robloxName','profileContact','nextEmail','orderSearch'])if($(id))$(id).value=''
   if($('promos'))$('promos').checked=false
 }
 async function inbox(team=false,mark=null){
   const run=++revision
   const list=$('inboxRows')
   if(!list)return
   try{
     const result=await rpc('inbox',{team,mark})
     if(run!==revision)return
     if(!Array.isArray(result?.rows))throw Error()
     $('inboxCount').textContent=result.count
     list.replaceChildren()
     if(!result.rows.length)list.textContent='You’re all caught up.'
     for(const event of result.rows){
       const row=make('article','','notice'+(event.unread?' fresh':''))
       const detail=make('div','')
       detail.append(make('strong',event.kind),make('p',[event.reference,time(event.happened)].filter(Boolean).join(' · ')))
       row.append(detail)
       const stock=['Low stock','Sold out'].includes(event.kind)
       const chat=event.kind.toLowerCase().includes('support')
       row.append(button(chat?'Support':stock?'Inventory':'Order',async()=>{
         if(event.unread)await inbox(team,event.id)
         if(team){
           if(chat){location.assign('admin-chat.html');return}
           $(stock?'stockSearch':'orderSearchInput').value=event.reference||''
           if(stock)services.Inventory.render();else services.filterOrdersAdmin()
           $(stock?'inventory':'orderSearchInput').scrollIntoView({block:'center'})
         }else if(chat){services.closeDashboardModal();services.Support.toggle()}
         else{$('orderSearch').value=event.reference||'';$('orderState').value='';services.switchDashTab('orders')}
       }))
       if(event.unread)row.append(button('Mark read',()=>inbox(team,event.id)))
       list.append(row)
     }
   }catch{if(run===revision){$('inboxCount').textContent='—';list.textContent='Notifications unavailable. Try refreshing later.'}}
 }
 function start(team=false){
   clearInterval(timer);inbox(team)
   timer=setInterval(()=>{if(!document.hidden&&(team?$('adminContent'):$('dashboardModal')).style.display!=='none')inbox(team)},30000)
 }
 function counts(data){
   orders=data
   const c=$('orderCounts')
   c.replaceChildren()
   for(const [label,n] of [['Recent orders',data.length],['Completed',data.filter(o=>o.status==='Completed').length],['Pending',data.filter(o=>['Processing','Pending'].includes(o.status)).length]]){
     const block=make('div','');block.append(make('strong',n),make('span',label));c.append(block)
   }
 }
 function filter(){
   const q=$('orderSearch').value.trim().toLowerCase(),state=$('orderState').value
   let matches=0
   Array.from($('userOrdersList').children).forEach((card,i)=>{
     const o=orders[i];if(!o)return
     const found=(!state||state===o.status)&&[o.order_id,o.item_id,o.game,o.payment_method].join(' ').toLowerCase().includes(q)
     card.style.display=found?'':'none';if(found)matches++
   })
   $('orderHint').textContent=orders.length&&!matches?'No matching orders.':''
 }
 function timeline(o){
   const d=make('details','','timeline'),list=make('ol','')
   d.append(make('summary','Order timeline'),list)
   d.ontoggle=async()=>{
     if(!d.open)return
     list.textContent='Loading…'
     try{
       const entries=await rpc('activity',{code:o.order_id})
       list.replaceChildren()
       for(const e of entries)list.append(make('li',e.label+' · '+time(e.time)))
       if(!entries.length)list.textContent='No recorded events for this order.'
     }catch{list.textContent='Timeline unavailable.'}
   }
   return d
 }
 function order(card,o){
   if(o.payment)card.append(make('p','Payment '+o.payment))
   if(o.reserved_until&&o.inventory_state==='held')card.append(make('p','Reserved until '+time(o.reserved_until)))
   card.append(timeline(o),button('Ask support',()=>{services.closeDashboardModal();services.Support.toggle();$('chatInputMsg').value=o.order_id}))
   if(o.status==='Completed'&&o.inventory_state!=='returned'){
     const a=make('a','Write a review','kbtn');a.href='vouch.html';card.append(a)
   }
 }
 async function security(action,b){
   const id=services.currentUser?.id
   if(!id||!await services.verifyCustomer()||id!==services.currentUser?.id)return
   b.disabled=true
   const note=$('securityNote')
   try{
     if(action==='email'){
       const mail=$('nextEmail')
       if(!mail.value.trim()||!mail.reportValidity())return
       if(!confirm('Request an email address change? Check your inboxes for confirmation.'))return
       const {error}=await services.auth.updateUser({email:mail.value.trim()},{emailRedirectTo:location.origin+'/'})
       if(error)throw error
       note.textContent='Check both inboxes for confirmation instructions.'
     }else{
       if((await services.auth.signOut({scope:'others'})).error)throw Error()
       note.textContent='Other sessions signed out. Existing access tokens expire on their usual schedule.'
     }
   }catch{note.textContent='Request failed. Sign in again and retry.'}finally{b.disabled=false}
 }
 return {inbox,start,clear,filter,counts,timeline,order,security,make,button,rpc}
}
