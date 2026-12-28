'use client'


import { useServices } from './Runtime'
export default function SupportWidget() {
  const services=useServices()
  return <>
<button className="chat-widget-btn" onClick={event => { services.shopServices.Support.toggle() }} title="Live Support">💬</button>
<div id="chatPopupBox" className="chat-popup-box">
  <div className="chat-header">
    <div className="chat-header-title" id="chatHeaderTitle">💬 Live Support</div>
    <button className="chat-close-btn" onClick={event => { services.shopServices.Support.toggle() }}>✕</button>
  </div>
  <div className="support-tools">
    <button id="askHuman">Talk to a person</button><a data-store-contact href="https://www.facebook.com/mark.bnsacc1" target="_blank" rel="noopener noreferrer">Facebook</a>
    <span>AI support · English / Tagalog / Taglish. Recent messages may go to OpenAI. Never share passwords, OTPs or payment details.</span>
  </div>
  <div className="chat-body" id="chatBodyContainer" role="log"><div className="chat-agent-msg">Hi! Kumusta? Send an ORD- code from your checkout browser or ask about the store.</div></div>
  <div className="support-tools" id="quickHelp">
    <button type="button">How to buy</button><button type="button">Order status</button><button type="button">Paano magbayad?</button>
  </div>
  <div className="support-status"><span id="supportNotice" role="status"></span><button id="supportRetry" hidden>Retry</button></div>
  <div className="chat-footer">
    <input type="text" id="chatInputMsg" className="chat-input" aria-label="Support message" placeholder="Order code or question…" />
    <button className="chat-send-btn" id="supportSend">Send</button>
  </div>
</div>
  </>
}
