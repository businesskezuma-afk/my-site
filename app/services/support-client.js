// Only same-origin calls. A support session is independent of the legacy marketplace profile.
export function createSupport(services){
  const $ = id => document.getElementById(id)
  let generation=0
  let ready, channel, topic, timer, active, refreshTimer, pending, busy=false, reading=false, dirty=false
  const offline = !services.liveStore && !services.config.kezSandbox && !services.config.labSupport
  const retryTest=services.config.labSupport===true && !services.liveStore && $('chatInputMsg') && location.search==='?chatTest=retry'
  const outage=retryTest || (services.config.labSupport===true && !services.liveStore && $('chatInputMsg') && location.search==='?chatTest=reconnect')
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
  const realtime=services.config.labSupport && $('chatInputMsg') ? services.labSupportClient(false,transport) : null
  const input = $('chatInputMsg')
  const area = $('chatBodyContainer')
  const probe = realtime && !services.liveStore && location.search==='?chatTest=realtime'
  let broadcasts=0, subscription='waiting', delivered=0
  function report(){
    if(outage)$('chatHeaderTitle').textContent=link+' · '+subscription+' · sockets '+attempts+' · polls '+polls+' · failed '+misses+' · last '+lastChange
    if(retryTest)$('chatHeaderTitle').textContent=link+' · sends '+sendAttempts+' · '+retryStatus
    if(probe)$('chatHeaderTitle').textContent='Polling off · '+subscription+' · events '+broadcasts+' · updates '+delivered
  }
  const note = $('supportNotice')
  if(outage){
    const controls=document.createElement('div')
    for(const mode of ['Offline','HTTP only','Online']){
      const button=node('button','',mode)
      button.type='button'
      button.onclick=()=>{
        link=mode
        if(mode!=='Online')socket?.close()
        report()
      }
      controls.append(button)
    }
    area.before(controls)
  }
  const labels = {admin:'Support', customer:'You', assistant:'AI support', system:'Support', order:'Order status'}
  function node(tag, cls, text){
    const el=document.createElement(tag)
    el.className=cls
    el.textContent=text
    return el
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
      $('chatHeaderTitle').textContent=data.mode==='human'?'💬 Human support':'💬 Live Support'
      $('askHuman').hidden=data.mode==='human'
      watch(data.thread)
    }
    const posts=data.posts||[]
    const key=JSON.stringify([data.thread,posts.at(-1)?.seq,data.mode])
    if(area.dataset.key===key)return
    area.dataset.key=key
    const nodes=posts.map(m=>{
      const own=m.actor==='customer'
      const el=node('div','chat-agent-msg'+(own?' mine':''),'')
      el.append(node('strong','support-label',labels[m.actor]||'Support'),document.createTextNode(m.body))
      return el
    })
    if(!nodes.length)nodes.push(node('div','chat-agent-msg',
      'Hi! Kumusta? Ask about checkout or send your ORD- code from this browser. For older orders, ask an agent.'))
    area.replaceChildren(...nodes)
    area.scrollTop=area.scrollHeight
  }
  async function refresh(fromBroadcast=false){
    if(reading){dirty=true;return}
    if($('chatPopupBox').style.display!=='flex')return
    reading=true
    try{
      const current=generation, target=active
      const data=await call({op:'read',staff:false,thread:target})
      if(current===generation && ($('chatPopupBox').style.display==='flex')){
        const before=area.dataset.key
        render(data)
        if(outage && before!==area.dataset.key)lastChange=fromBroadcast===true?'Realtime':fromBroadcast==='poll'?'poll':'initial'
        if(probe&&fromBroadcast===true&&before!==area.dataset.key)delivered++
        report()
      }
      if(!busy&&!pending){note.textContent='';$('supportRetry').hidden=true}
    }catch(e){
      if(outage&&fromBroadcast==='poll'){misses++;report()}
      note.textContent=e.message
      $('supportRetry').hidden=false
    }
    finally{reading=false;if(dirty){dirty=false;refresh()}}
  }
  async function send(op='send'){
    if(busy || offline)return
    const text=['reply','send'].includes(op)?input.value.trim():undefined
    if(text==='')return
    if(!pending||pending.op!==op||pending.text!==text||pending.thread!==active)
      pending={op,staff:false,thread:active,text,request:crypto.randomUUID()}
    busy=true
    input.disabled=true
    $('supportSend').disabled=true
    $('supportRetry').hidden=true
    note.textContent='Sending…'
    $('quickHelp')?.querySelectorAll('button').forEach(button=>button.disabled=true)
    try{
      await call(pending)
      if(text)input.value=''
      pending=null
      if(retryTest&&op==='send'){retryStatus+=' · confirmed';report();originalRequest=undefined}
      note.textContent=''
    }catch(e){note.textContent=e.message;$('supportRetry').hidden=false}
    finally{
      busy=false;input.disabled=false;$('supportSend').disabled=false
      $('quickHelp')?.querySelectorAll('button').forEach(button=>button.disabled=false)
      refresh();input.focus()
    }
  }
  function toggle(){
    const box=$('chatPopupBox')
    clearInterval(timer)
    if(box.style.display==='flex'){
      box.style.display='none';watch(null);return
    }
    box.style.display='flex'
    if(offline){
      note.textContent='Preview · Quick help only. Live chat is not connected.'
      area.replaceChildren(node('div','chat-agent-msg','Hi! Kumusta? Choose a topic below or contact a person on Facebook.'))
      return
    }
    if(!pending)note.textContent='Connecting…'
    refresh()
    if(!probe)timer=setInterval(()=>{if(outage)polls++;refresh('poll')},12000)
    input.focus()
  }
  if(input){
    {
      const help=[
        'Choose a listing → View details & checkout → On-site checkout or Facebook.',
        'In connected chat, send your ORD- code from the checkout browser. For older orders, contact an agent.',
        'Piliin ang GCash o MariBank sa checkout. Sa agent lang ipa-verify ang bayad. Huwag magbigay ng OTP.'
      ]
      $('quickHelp').querySelectorAll('button').forEach((button,i)=>{
        button.onclick=()=>{
          if(offline){
            area.replaceChildren(node('div','chat-agent-msg',help[i]))
          }else{
            input.value=button.textContent
            send()
          }
        }
      })
      if(offline){
        input.disabled=true
        input.placeholder='Choose a topic above'
        $('supportSend').disabled=true
        $('askHuman').hidden=true
      }
    }
    input.maxLength=1000
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.repeat){e.preventDefault();send()}}
    $('supportSend').onclick=()=>send()
    $('supportRetry').onclick=()=>{$('supportRetry').hidden=true;if(pending)send(pending.op);else refresh()}
    $('askHuman').onclick=()=>send('human')

  }
  function resetView(){
    generation++
    ready=null;pending=null
    if(input){input.value='';render({});if($('chatPopupBox').style.display==='flex')toggle()}
  }
  return {realtime,call,toggle,resetView,async logout(){
    resetView()
    await post({op:'logout'})
  }}
}
