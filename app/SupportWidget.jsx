'use client'
import {chatText} from './services/chat-text.mjs'
import {Control,useField} from './Control'

import {useLayoutEffect,useRef} from 'react'


import { useServices } from './Runtime'
export default function SupportWidget() {
  const services=useServices()
  const support=services?.shopServices.Support
  const {busy,posts,help}=useField('conversation')
  const area=useRef(null)
  useLayoutEffect(()=>{area.current.scrollTop=area.current.scrollHeight},[posts,help])
  const labels={admin:'Support', customer:'You', assistant:'AI support', system:'Support', order:'Order status'}
  return <>
<button className="chat-widget-btn" onClick={event => { services.shopServices.Support.toggle() }} title="Live Support">💬</button>
<Control as="div" id="chatPopupBox" className="chat-popup-box">
  <div className="chat-header">
    <Control as="div" className="chat-header-title" id="chatHeaderTitle">💬 Live Support</Control>
    <button className="chat-close-btn" onClick={event => { services.shopServices.Support.toggle() }}>✕</button>
  </div>
  <div className="support-tools">
    <Control as="button" id="askHuman" onClick={()=>support.send('human')}>Talk to a person</Control><Control as="a" stateKey="contactLink" data-store-contact href="https://www.facebook.com/mark.bnsacc1" target="_blank" rel="noopener noreferrer">Facebook</Control>
    <span>AI support · Replies in English. Recent messages may go to OpenAI. Never share passwords, OTPs or payment details.</span>
  </div>
  {support?.outage&&<div>{['Offline','HTTP only','Online'].map(mode=><button key={mode} type="button" onClick={()=>support.connect(mode)}>{mode}</button>)}</div>}
  <div ref={area} className="chat-body" id="chatBodyContainer" role="log">
    {!help&&posts?.length?posts.map(m=><div key={m.seq} className={'chat-agent-msg'+(m.actor==='customer'?' mine':'')}>
      <strong className="support-label">{labels[m.actor]||'Support'}</strong>{chatText(m)}
    </div>):<div className="chat-agent-msg">{help||(posts?'Hi! Ask about checkout or send your ORD- code from this browser. For older orders, ask an agent.':'Hi! Send an ORD- code from your checkout browser or ask about the store.')}</div>}
  </div>
  <div className="support-tools" id="quickHelp">
    {['How to buy','Order status','How to pay'].map((title,i)=><button type="button" key={title} disabled={busy} onClick={()=>support.quick(i,title)}>{title}</button>)}
  </div>
  <div className="support-status"><Control as="span" id="supportNotice" role="status"></Control><Control as="button" id="supportRetry" onClick={()=>support.retry()} hidden>Retry</Control></div>
  <div className="chat-footer">
    <Control as="input" type="text" id="chatInputMsg" maxLength={1000} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!e.repeat){e.preventDefault();support.send()}}} className="chat-input" aria-label="Support message" placeholder="Order code or question…" />
    <Control as="button" className="chat-send-btn" id="supportSend" onClick={()=>support.send()}>Send</Control>
  </div>
</Control>
  </>
}
