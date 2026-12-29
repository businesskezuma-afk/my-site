import {read,patch,set,registered} from './fields.js'
// No customer identifiers are accepted by these RPCs. Supabase determines the caller.
export function createActivity(services){

 const time=v=>new Date(v).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'})

 async function rpc(op,params={}){
   const {data,error}=await services.supabaseClient.rpc('kez_'+op,params)
   if(error)throw error
   return data
 }
 let revision=0,timer,orders=[]
 function clear(){
   revision++;clearInterval(timer);orders=[];patch('activity',{events:[],counts:[],filter:null})
   for(const id of ['inboxRows','orderCounts','verifiedEmail','inboxCount'])set(id,'text','')
   for(const id of ['robloxName','profileContact','nextEmail','orderSearch'])if(registered(id))set(id,'value','')
   if(registered('promos'))set('promos','checked',false)
 }
 async function inbox(team=false,mark=null){
   const run=++revision
   const list='inboxRows'
   if(!registered(list))return
   try{
     const result=await rpc('inbox',{team,mark})
     if(run!==revision)return
     if(!Array.isArray(result?.rows))throw Error()
     set('inboxCount','text',result.count)
     set('inboxRows','text',result.rows.length?undefined:'You’re all caught up.')
     set('activity','events',result.rows)
   }catch{if(run===revision){set('inboxCount','text','—');set(list,'text','Notifications unavailable. Try refreshing later.')}}
 }
 async function follow(event,team){
       const stock=['Low stock','Sold out'].includes(event.kind)
       const chat=event.kind.toLowerCase().includes('support')

         if(event.unread)await inbox(team,event.id)
         if(team){
           if(chat){location.assign('admin-chat.html');return}
           set(stock?'stockSearch':'orderSearchInput','value',event.reference||'')
           if(stock)services.Inventory.render();else services.filterOrdersAdmin()
           set(stock?'inventory':'orderSearchInput','scrollRequest',{block:'center'})
         }else if(chat){services.closeDashboardModal();services.Support.toggle()}
         else{set('orderSearch','value',event.reference||'');set('orderState','value','');services.switchDashTab('orders')}
 }
 function start(team=false){
   clearInterval(timer);inbox(team)
   timer=setInterval(()=>{if(!document.hidden&&read(team?'adminContent':'dashboardModal').display!=='none')inbox(team)},30000)
 }
 function counts(data){
   orders=data
   set('orderCounts','text',undefined)
   set('activity','counts',[['Recent orders',data.length],['Completed',data.filter(o=>o.status==='Completed').length],['Pending',data.filter(o=>['Processing','Pending'].includes(o.status)).length]])
 }
 function filter(){
   const q=read('orderSearch').value.trim().toLowerCase(),state=read('orderState').value
   const visible=orders.filter(o=>(!state||state===o.status)&&[o.order_id,o.item_id,o.game,o.payment_method].join(' ').toLowerCase().includes(q)).map(o=>o.order_id)
   set('activity','filter',visible)
   set('orderHint','text',orders.length&&!visible.length?'No matching orders.':'')
 }
 function ask(code){
   services.closeDashboardModal()
   services.Support.toggle()
   set('chatInputMsg','value',code)
 }
 async function security(action){
   const id=services.currentUser?.id
   if(!id||!await services.verifyCustomer()||id!==services.currentUser?.id)return

   const note='securityNote'
   try{
     if(action==='email'){
       const mail='nextEmail'
       if(!read(mail).value.trim())return
       if(!confirm('Request an email address change? Check your inboxes for confirmation.'))return
       const {error}=await services.auth.updateUser({email:read(mail).value.trim()},{emailRedirectTo:location.origin+'/'})
       if(error)throw error
       set(note,'text','Check both inboxes for confirmation instructions.')
     }else{
       if((await services.auth.signOut({scope:'others'})).error)throw Error()
       set(note,'text','Other sessions signed out. Existing access tokens expire on their usual schedule.')
     }
   }catch{set(note,'text','Request failed. Sign in again and retry.')}
 }
 function stop(){clearInterval(timer);revision++}
 return {stop,inbox,start,clear,filter,counts,follow,ask,security,rpc,time}
}
