'use client'
import {useStoreView} from './useStoreView'
import {Control} from './Control'
export default function Hero() {
  const state=useStoreView('availability','checking')
  const labels={checking:'CHECKING STATUS',polling:'RECONNECTING · PERIODIC REFRESH',unavailable:'TEMPORARILY UNAVAILABLE',offline:'OFFLINE (MESSAGE ONLY)',online:'ONLINE & READY',lab:'TEST STORE'}
  const live=state==='online'||state==='lab'
  const color=state==='checking'||state==='polling'?'#ffd580':!live?'#ff938c':null
  return (
<div className="hero-showcase">
  <div className="header">
    <div className="hero-eyebrow">KEZRBLX STORE</div>
    <h1>Digital &amp; gaming <span>marketplace.</span></h1>
    <p>Find available Roblox, Minecraft, and Digital Accounts quickly and easily.</p>
    <a className="hero-cta" href="#catalog">Browse marketplace →</a>
    <div className="status-badges-row">
      <div id="onlineBadgeContainer" className="online-badge" role="status"
        style={color?{color,borderColor:color+'55',background:color+'12'}:undefined}>
        <span id="onlineDot" className="online-dot" style={color?{background:color,boxShadow:'none',animation:'none'}:undefined}/>
        <span id="onlineText">{labels[state]}</span>
      </div>
      {live && <div className="live-status">
        <span className="live-dot"></span>
        <span>LIVE INVENTORY</span>
        <span className="live-time">• UPDATED <Control as="span" id="updateTime">--:--:--</Control></span>
      </div>}
    </div>
  </div>
  <div className="hero-banner-card">
    <img src="kezuma.webp" width="2172" height="724" fetchPriority="high" alt="KEZUMA Gaming &amp; Digital Marketplace — Roblox, Minecraft and Digital Goods" />
    <div className="hero-overlay-gradient"></div>
    <div className="hero-badge-float">
      KEZRBLX STORE • OFFICIAL MARKETPLACE
    </div>
  </div>
</div>
  )
}
