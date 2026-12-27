// Only same-origin calls. A support session is independent of the legacy marketplace profile.
const Support = (() => {
  const $ = id => document.getElementById(id)
  let generation=0
  let ready, channel, topic, timer, active, refreshTimer, pending, busy=false, reading=false, dirty=false
  const admin = !!$('adminReplyInput')
  const offline = !liveStore && !window.kezSandbox
  const input = $(admin?'adminReplyInput':'chatInputMsg')
  const area = $(admin?'chatMessagesArea':'chatBodyContainer')
  const note = $('supportNotice')
  const labels = {admin:'Support', customer:admin?'Customer':'You', assistant:'AI support', system:'Support', order:'Order status'}
  function node(tag, cls, text){
    const el=document.createElement(tag)
    el.className=cls
    el.textContent=text
    return el
  }
  async function post(data){
    const headers={'Content-Type':'application/json','X-Kez-Support':'1'}
    if(data.staff || !['init','logout'].includes(data.op)){
      const {data:{session},error}=await supabaseClient.auth.getSession()
      if(error || (data.staff&&!session))throw Error('Sign in again.')
      if(session)headers.Authorization='Bearer '+session.access_token
    }
    let res
    try{
      res=await fetch('/api/support',{method:'POST',credentials:'same-origin',headers,
        body:JSON.stringify(data),signal:AbortSignal.timeout(26000)})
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
    if(channel)supabaseClient.removeChannel(channel)
    topic=next
    if(!next)return
    channel=supabaseClient.channel('support:'+next).on('broadcast',{event:'refresh'},()=>{
      // Broadcast payloads are untrusted. Refetch the authorized snapshot instead.
      if(!refreshTimer)refreshTimer=setTimeout(()=>{refreshTimer=null;refresh()},350)
    }).subscribe()
  }
  function render(data){
    if(admin){
      $('chatInputArea').style.display=data.thread&&data.mode!=='archived'?'flex':'none'
      $('staffActions').hidden=!data.thread||data.mode==='archived'
      $('chatHeaderTitle').textContent=data.thread?'Conversation '+data.thread.slice(0,8)+' · '+data.mode:'Select a conversation'
    }else{
      $('chatHeaderTitle').textContent=data.mode==='human'?'💬 Human support':'💬 Live Support'
      $('askHuman').hidden=data.mode==='human'
      watch(data.thread)
    }
    const posts=data.posts||[]
    const key=JSON.stringify([data.thread,posts.at(-1)?.seq,data.mode])
    if(area.dataset.key===key)return
    area.dataset.key=key
    const nodes=posts.map(m=>{
      const own=m.actor===(admin?'admin':'customer')
      const el=node('div',admin?'msg-bubble '+(own?'admin':'customer'):'chat-agent-msg'+(own?' mine':''),'')
      el.append(node('strong','support-label',labels[m.actor]||'Support'),document.createTextNode(m.body))
      return el
    })
    if(!nodes.length)nodes.push(node('div',admin?'empty-chat':'chat-agent-msg',admin?'Select a conversation.':
      'Hi! Kumusta? Ask about checkout or send your ORD- code from this browser. For older orders, ask an agent.'))
    area.replaceChildren(...nodes)
    area.scrollTop=area.scrollHeight
  }
  async function refresh(){
    if(reading){dirty=true;return}
    if(!admin && $('chatPopupBox').style.display!=='flex')return
    reading=true
    try{
      if(admin){
        const list=await call({op:'list',staff:true})
        const filter=$('chatFilter').value,query=$('chatQuery').value.toLowerCase().trim()
        const visible=list.filter(t=>(!filter||t.mode===filter||(filter==='waiting'&&t.waiting&&t.mode!=='archived'))&&t.id.toLowerCase().includes(query))
        $('convCount').textContent=visible.length
        $('conversationsList').replaceChildren(...visible.map(t=>{
          const button=node('button','conv-item'+(active===t.id?' active':''),'')
          button.append(node('span','conv-name','Customer '+t.id.slice(0,8)),node('span','conv-preview',
            (t.waiting&&t.mode!=='archived'?'Waiting':t.mode)+' · '+new Date(t.updated_at).toLocaleTimeString()))
          button.onclick=()=>{
            if(busy||active===t.id)return
            active=t.id;pending=null;input.value='';render({});refresh()
          }
          return button
        }))
        if(!list.some(t=>t.id===active))active=null
        if(!active){render({});if(!busy&&!pending)note.textContent='';return}
      }
      const current=generation, target=active
      const data=await call({op:'read',staff:admin,thread:target})
      if(current===generation && (admin||$('chatPopupBox').style.display==='flex'))render(data)
      if(!busy&&!pending){note.textContent='';$('supportRetry').hidden=true}
    }catch(e){
      note.textContent=e.message
      $('supportRetry').hidden=false
      if(admin){active=null;render({});$('conversationsList').replaceChildren()}
    }
    finally{reading=false;if(dirty){dirty=false;refresh()}}
  }
  async function send(op=admin?'reply':'send'){
    if(busy || (admin&&!active) || offline)return
    const text=['reply','send'].includes(op)?input.value.trim():undefined
    if(text==='')return
    if(!pending||pending.op!==op||pending.text!==text||pending.thread!==active)
      pending={op,staff:admin,thread:active,text,request:crypto.randomUUID()}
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
    timer=setInterval(refresh,12000)
    input.focus()
  }
  if(input){
    if(!admin){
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
    if(admin){
      $('archiveChat').onclick=()=>send('archive')
      $('chatFilter').onchange=refresh
      let searchTimer
      $('chatQuery').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(refresh,300)}
      watch('staff')
      refresh()
      timer=setInterval(refresh,12000)
    }
  }
  function resetView(){
    generation++
    ready=null;pending=null
    if(input&&!admin){input.value='';render({});if($('chatPopupBox').style.display==='flex')toggle()}
  }
  return {call,toggle,resetView,async logout(){
    resetView()
    await post({op:'logout'})
  }}
})()
