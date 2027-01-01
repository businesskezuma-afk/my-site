'use client'

import {chatText} from '../services/chat-text.mjs'
import { useServices } from '../Runtime'
import {useContext,useEffect,useRef,useState} from 'react'
import {Ready} from '../Runtime'

const labels={admin:'Support',customer:'Customer',assistant:'AI support',system:'Support',order:'Order status'}

function Messages({snapshot}) {
  const area=useRef(null)
  const posts=snapshot?.posts || []
  const last=posts.at(-1)?.seq
  useEffect(()=>{
    area.current.scrollTop=area.current.scrollHeight
  },[snapshot?.thread,last])
  return <div ref={area} id="chatMessagesArea" className="chat-messages" role="log">
    {!posts.length && <div className="empty-chat">{snapshot?'No messages yet.':'Select a conversation.'}</div>}
    {posts.map(post=><div key={post.seq} className={'msg-bubble '+(post.actor==='admin'?'admin':'customer')}>
      <strong className="support-label">{labels[post.actor]||'Support'}</strong>{chatText(post)}
    </div>)}
  </div>
}

function Queue({threads,active,select,busy}) {
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('')
  const visible=threads?.filter(t=>(!filter||t.mode===filter||
    (filter==='waiting'&&t.waiting&&t.mode!=='archived'))&&t.id.toLowerCase().includes(query.toLowerCase().trim()))
  return <div className="conv-sidebar">
    <div className="sidebar-header">Conversations (<span id="convCount">{visible?.length||0}</span>)</div>
    <input type="search" id="chatQuery" placeholder="Find conversation ID" aria-label="Conversation ID" value={query} onChange={e=>setQuery(e.target.value)}/>
    <select id="chatFilter" aria-label="Queue" value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="">All recent</option><option value="waiting">Waiting</option>
      <option value="human">Human support</option><option value="ai">Automated</option><option value="archived">Archived</option>
    </select>
    <div className="conv-list" id="conversationsList">
      {!visible ? 'Loading conversations...' : !visible.length ? 'No matching conversations.' : visible.map(t=>
        <button key={t.id} className={'conv-item'+(active===t.id?' active':'')} disabled={busy} onClick={()=>select(t.id)}>
          <span className="conv-name">Customer {t.id.slice(0,8)}</span>
          <span className="conv-preview">{t.waiting&&t.mode!=='archived'?'Waiting':t.mode} · {new Date(t.updated_at).toLocaleTimeString()}</span>
        </button>)}
    </div>
  </div>
}

function Inbox() {
  const services=useServices()
  const probe=services.labSupport===true && location.search==='?chatTest=realtime'
  const [subscription,setSubscription]=useState('connecting')
  const [events,setEvents]=useState(0)
  const [updates,setUpdates]=useState(0)
  const network=services.staffChat.network
  const [link,setLink]=useState('Online')
  const [polls,setPolls]=useState(0)
  const [failures,setFailures]=useState(0)
  const [source,setSource]=useState('none')
  const [threads,setThreads]=useState(null)
  const [active,setActive]=useState(null)
  const [snapshot,setSnapshot]=useState(null)
  const [draft,setDraft]=useState('')
  const [busy,setBusy]=useState(false)
  const [readError,setReadError]=useState('')
  const [sendError,setSendError]=useState('')
  const pending=useRef(null)
  const sending=useRef(false)
  const refresh=useRef(null)
  const input=useRef(null)
  const writable=snapshot?.thread===active && snapshot?.mode!=='archived'

  useEffect(()=>{
    let disposed=false,reading=false,dirty=false,queuedEvent=false,lastSeq
    async function load(broadcast=false){
      if(disposed)return
      if(reading){dirty=true;if(broadcast===true||!queuedEvent)queuedEvent=broadcast;return}
      reading=true
      try {
        const list=await services.staffChat.call({op:'list',staff:true})
        if(disposed)return
        setThreads(list)
        if(active && !list.some(t=>t.id===active)){
          setActive(null)
          setSnapshot(null)
          setDraft('')
          pending.current=null
          setSendError('')
        } else if(active){
          const data=await services.staffChat.call({op:'read',staff:true,thread:active})
          if(disposed)return
          if(data.thread!==active)throw Error('Conversation unavailable.')
          const latest=data.posts.at(-1)
          if(probe && broadcast===true && latest?.actor==='customer' && latest.seq!==lastSeq)setUpdates(n=>n+1)
          if(network && latest && latest.seq!==lastSeq)setSource(broadcast===true?'Realtime':broadcast==='poll'?'poll':'initial')
          lastSeq=latest?.seq
          setSnapshot(data)
        }
        setReadError('')
      } catch(error) {
        if(!disposed&&network&&broadcast==='poll')setFailures(n=>n+1)
        if(!disposed){setReadError(error.message);setThreads([]);setSnapshot(null)}
      } finally {
        reading=false
        if(dirty){dirty=false;const event=queuedEvent;queuedEvent=false;load(event)}
      }
    }
    refresh.current=load
    load()
    return ()=>{disposed=true}
  },[active,probe,network])

  useEffect(()=>{
    let timer
    const unsubscribe=services.staffChat.watch(()=>{
      if(probe||network)setEvents(n=>n+1)
      clearTimeout(timer)
      timer=setTimeout(()=>refresh.current(true),350)
    },probe||network?setSubscription:undefined)
    const interval=probe?null:setInterval(()=>{
      if(network)setPolls(n=>n+1)
      refresh.current('poll')
    },12000)
    return ()=>{clearInterval(interval);clearTimeout(timer);unsubscribe()}
  },[probe,network])

  function select(id){
    if(sending.current||active===id)return
    setSnapshot(null)
    setDraft('')
    setSendError('')
    pending.current=null
    setActive(id)
  }

  async function send(op,retry=false){
    if(sending.current||(!writable&&!retry))return
    const text=op==='reply'?draft.trim():undefined
    if(text==='')return
    const last=pending.current
    if(retry && !last)return
    if(last && (last.op!==op||last.thread!==active||last.text!==text))return
    const action=last||{op,staff:true,thread:active,text,request:crypto.randomUUID()}
    pending.current=action
    sending.current=true
    setBusy(true)
    setSendError('')
    try {
      // A failed refresh clears the snapshot. Revalidate before replaying the exact action.
      if(retry&&!writable){
        const current=await services.staffChat.call({op:'read',staff:true,thread:action.thread})
        if(pending.current!==action)return
        if(current.thread!==action.thread||!['ai','human'].includes(current.mode))
          throw Error('Conversation unavailable.')
        setSnapshot(current)
        setReadError('')
      }
      await services.staffChat.call(action)
      if(text)setDraft('')
      if(op==='archive')setSnapshot(null)
      pending.current=null
    } catch(error) {
      setSendError(error.message)
    } finally {
      sending.current=false
      setBusy(false)
      refresh.current()
      requestAnimationFrame(()=>input.current?.focus())
    }
  }

  return <div className="main-layout">
    <Queue threads={threads} active={active} select={select} busy={busy}/>
    <div className="chat-pane">
      {network&&<div>
        <div role="status">{network.retry ? network.mode+' · '+network.retry : <>{link} · {subscription} · sockets {network.attempts} · polls {polls} · failed {failures} · events {events} · last {source}</>}</div>
        {['Offline','HTTP only','Online'].map(mode=><button key={mode} type="button" onClick={()=>{network.change(mode);setLink(mode)}}>{mode}</button>)}
      </div>}
      {probe&&<div role="status">Polling off · {subscription} · events {events} · customer updates {updates}</div>}
      <div className="chat-header-info" id="chatHeaderTitle">
        {snapshot?'Conversation '+active.slice(0,8)+' · '+snapshot.mode:'Select a conversation'}
      </div>
      <Messages snapshot={snapshot}/>
      <div className="support-status">
        <span id="supportNotice" role="status">{busy?'Sending…':readError||sendError}</span>
        <button id="supportRetry" hidden={busy||(!readError&&!sendError)}
          onClick={()=>pending.current?send(pending.current.op,true):refresh.current()}>Retry</button>
      </div>
      <div id="staffActions" className="support-tools" hidden={!writable}>
        <button id="askHuman" disabled={busy||!!sendError} onClick={()=>send('human')}>Take over</button>
        <button id="archiveChat" disabled={busy||!!sendError} onClick={()=>send('archive')}>Archive</button>
      </div>
      <div className="chat-input-area" id="chatInputArea" style={{display:writable?'flex':'none'}}>
        <input ref={input} id="adminReplyInput" className="form-control" aria-label="Reply" placeholder="Reply as support…" maxLength={1000}
          value={draft} disabled={busy||!!sendError} onChange={e=>setDraft(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!e.repeat){e.preventDefault();send('reply')}}}/>
        <button className="btn" id="supportSend" disabled={busy||!!sendError} onClick={()=>send('reply')}>Send</button>
      </div>
    </div>
  </div>
}

export default function StaffChat() {
  const services=useServices()
  const ready=useContext(Ready)
  const [authorized,setAuthorized]=useState(false)
  useEffect(()=>{
    if(!ready)return
    let current=true
    async function check(){
      const allowed=await services.staffChat.authorized()
      if(!current)return
      setAuthorized(allowed)
      if(!allowed)location.replace('admin.html')
    }
    check()
    const interval=setInterval(check,30000)
    return ()=>{current=false;clearInterval(interval)}
  },[ready])
  return <>
    <div className="top-bar">
      <h2>💬 Live Support Dashboard</h2>
      <a href="admin.html" className="back-btn"><span>←</span> Back to Admin Panel</a>
    </div>
    {authorized?<Inbox/>:<p role="status">Verifying staff access…</p>}
  </>
}
