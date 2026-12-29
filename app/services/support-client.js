import {read,patch,set} from './fields.js'
// Only same-origin calls. A support session is independent of the legacy marketplace profile.
export function createSupport(services){

  let generation=0
  let ready, channel, topic, timer, active, refreshTimer, pending, busy=false, reading=false, dirty=false
  const offline = !services.liveStore && !services.config.kezSandbox && !services.config.labSupport
  const retryTest=services.config.labSupport===true && !services.liveStore && services.customerChat && location.search==='?chatTest=retry'
  const outage=retryTest || (services.config.labSupport===true && !services.liveStore && services.customerChat && location.search==='?chatTest=reconnect')
  let dropAck=retryTest,originalRequest,sendAttempts=0,retryStatus='Drop first confirmation'
  let link='Online',socket,attempts=0,polls=0,misses=0,lastChange='none'
  // Only the opt-in guest client uses this transport. The SDK owns all reconnects.
  const transport=outage ? class extends WebSocket {
    constructor(...args){
      super(...args)
      socket=this
      attempts++
      if(link!=='Online')this.close()
      report()
    }
  } : undefined
  const realtime=services.config.labSupport && services.customerChat ? services.labSupportClient(false,transport) : null
  const input = services.customerChat?'chatInputMsg':null
  const probe = realtime && !services.liveStore && location.search==='?chatTest=realtime'
  let broadcasts=0, subscription='waiting', delivered=0
  function report(){
    if(outage)set('chatHeaderTitle','text',link+' · '+subscription+' · sockets '+attempts+' · polls '+polls+' · failed '+misses+' · last '+lastChange)
    if(retryTest)set('chatHeaderTitle','text',link+' · sends '+sendAttempts+' · '+retryStatus)
    if(probe)set('chatHeaderTitle','text','Polling off · '+subscription+' · events '+broadcasts+' · updates '+delivered)
  }
  const note = 'supportNotice'
  let messageKey
  function connect(mode){
    link=mode
    if(mode!=='Online')socket?.close()
    report()
  }
  async function post(data){
    if(outage&&link==='Offline')throw Error('Simulated chat outage')
    const headers={'Content-Type':'application/json','X-Kez-Support':'1'}
    if(data.staff || !['init','logout'].includes(data.op)){
      const {data:{session},error}=await services.supabaseClient.auth.getSession()
      if(error || (data.staff&&!session))throw Error('Sign in again.')
      if(session)headers.Authorization='Bearer '+session.access_token
    }
    let res
    try{
      if(retryTest&&data.op==='send'){
        if(originalRequest)retryStatus=data.request===originalRequest?'Same request ID':'Different request ID'
        originalRequest ||= data.request
        sendAttempts++
        report()
      }
      res=await fetch('/api/support',{method:'POST',credentials:'same-origin',headers,
        body:JSON.stringify(data),signal:AbortSignal.timeout(26000)})
      // Simulate losing the response after a successful server write.
      if(dropAck&&data.op==='send'&&res.ok){
        dropAck=false
        retryStatus='Confirmation lost'
        link='Offline'
        socket?.close()
        report()
        throw Error('Simulated lost acknowledgement')
      }
    }catch{throw Error('Connection interrupted. Please retry.')}
    if(!res.ok){
      if(res.status===401)ready=null
      const message=({400:'Check your input.',401:'Session expired. Retry or sign in again.',
        403:'Access denied.',409:data.op==='review'?'This order is ineligible or already reviewed.':'Item unavailable or conversation archived.',422:'This payment method is no longer available. Refresh the page and choose another.',429:'Please wait one minute before retrying.'})[res.status]
      throw Error(message||'Support service unavailable. Retry or contact us via Facebook.')
    }
    return res.json()
  }
  async function call(data){
    if(!data.staff){
      if(offline)throw Error('Preview only. Connect a sandbox to enable orders and chat.')
      ready ||= post({op:'init'}).catch(e=>{ready=null;throw e})
      await ready
    }
    return post(data)
  }
  function watch(next){
    if(topic===next)return
    if(channel)(realtime||services.supabaseClient).removeChannel(channel)
    topic=next
    if(!next)return
    if(probe){subscription='connecting';broadcasts=delivered=0;report()}
    channel=(realtime||services.supabaseClient).channel('support:'+next).on('broadcast',{event:'refresh'},()=>{
      if(topic!==next)return
      if(probe){broadcasts++;report()}
      // Broadcast payloads are untrusted. Refetch the authorized snapshot instead.
      if(!refreshTimer)refreshTimer=setTimeout(()=>{refreshTimer=null;refresh(true)},350)
    }).subscribe(state=>{if((probe||outage)&&topic===next){subscription=state;report()}})
  }
  function render(data){
    {
      set('chatHeaderTitle','text',data.mode==='human'?'💬 Human support':'💬 Live Support')
      set('askHuman','hidden',data.mode==='human')
      watch(data.thread)
    }
    const posts=data.posts||[]
    const key=JSON.stringify([data.thread,posts.at(-1)?.seq,data.mode])
    if(messageKey===key)return
    messageKey=key
    patch('conversation',{posts,help:null})
  }
  async function refresh(fromBroadcast=false){
    if(reading){dirty=true;return}
    if(read('chatPopupBox').display!=='flex')return
    reading=true
    try{
      const current=generation, target=active
      const data=await call({op:'read',staff:false,thread:target})
      if(current===generation && (read('chatPopupBox').display==='flex')){
        const before=messageKey
        render(data)
        if(outage && before!==messageKey)lastChange=fromBroadcast===true?'Realtime':fromBroadcast==='poll'?'poll':'initial'
        if(probe&&fromBroadcast===true&&before!==messageKey)delivered++
        report()
      }
      if(!busy&&!pending){set(note,'text','');set('supportRetry','hidden',true)}
    }catch(e){
      if(outage&&fromBroadcast==='poll'){misses++;report()}
      set(note,'text',e.message)
      set('supportRetry','hidden',false)
    }
    finally{reading=false;if(dirty){dirty=false;refresh()}}
  }
  async function send(op='send'){
    if(busy || offline)return
    const text=['reply','send'].includes(op)?read('chatInputMsg').value.trim():undefined
    if(text==='')return
    if(!pending||pending.op!==op||pending.text!==text||pending.thread!==active)
      pending={op,staff:false,thread:active,text,request:crypto.randomUUID()}
    busy=true
    set('chatInputMsg','disabled',true)
    set('supportSend','disabled',true)
    set('supportRetry','hidden',true)
    set(note,'text','Sending…')
      set('conversation','busy',true)
    try{
      await call(pending)
      if(text)set('chatInputMsg','value','')
      pending=null
      if(retryTest&&op==='send'){retryStatus+=' · confirmed';report();originalRequest=undefined}
      set(note,'text','')
    }catch(e){set(note,'text',e.message);set('supportRetry','hidden',false)}
    finally{
      busy=false;set('chatInputMsg','disabled',false);set('supportSend','disabled',false)
      set('conversation','busy',false)
      refresh();set('chatInputMsg','focusRequest',{})
    }
  }
  function toggle(){
    const box='chatPopupBox'
    clearInterval(timer)
    if(read(box).display==='flex'){
      set(box,'display','none');watch(null);return
    }
    set(box,'display','flex')
    if(offline){
      set(note,'text','Preview · Quick help only. Live chat is not connected.')
      set('conversation','help','Hi! Kumusta? Choose a topic below or contact a person on Facebook.')
      return
    }
    if(!pending)set(note,'text','Connecting…')
    refresh()
    if(!probe)timer=setInterval(()=>{if(outage)polls++;refresh('poll')},12000)
    set('chatInputMsg','focusRequest',{})
  }
  if(input){
    {
      const help=[
        'Choose a listing → View details & checkout → On-site checkout or Facebook.',
        'In connected chat, send your ORD- code from the checkout browser. For older orders, contact an agent.',
        'Piliin ang GCash o MariBank sa checkout. Sa agent lang ipa-verify ang bayad. Huwag magbigay ng OTP.'
      ]
      set('conversation','topics',help)
      if(offline){
        set('chatInputMsg','disabled',true)
        set('chatInputMsg','placeholder','Choose a topic above')
        set('supportSend','disabled',true)
        set('askHuman','hidden',true)
      }
    }
  }
  function quick(i,text){
    if(offline)set('conversation','help',read('conversation').topics[i])
    else{set('chatInputMsg','value',text);send()}
  }
  function retry(){
    set('supportRetry','hidden',true)
    if(pending)send(pending.op)
    else refresh()
  }
  function resetView(){
    generation++
    ready=null;pending=null
    if(input){set('chatInputMsg','value','');render({});if(read('chatPopupBox').display==='flex')toggle()}
  }
  function stop(){
    generation++
    clearInterval(timer)
    clearTimeout(refreshTimer)
    watch(null)
  }
  return {stop,outage,connect,send,quick,retry,realtime,call,toggle,resetView,async logout(){
    resetView()
    await post({op:'logout'})
  }}
}
