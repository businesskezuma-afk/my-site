import {Control} from './Control'
export default function Hero() {
  return (
<div className="hero-showcase">
  <div className="header">
    <div className="hero-eyebrow">KEZRBLX STORE</div>
    <h1>Digital &amp; gaming <span>marketplace.</span></h1>
    <p>Find available Roblox, Minecraft, and Digital Accounts quickly and easily.</p>
    <a className="hero-cta" href="#catalog">Browse marketplace →</a>
    <div className="status-badges-row">
      <Control as="div" id="onlineBadgeContainer" className="online-badge">
        <Control as="span" id="onlineDot" className="online-dot"></Control>
        <Control as="span" id="onlineText">ONLINE & READY</Control>
      </Control>
      <div className="live-status">
        <span className="live-dot"></span>
        <span>LIVE INVENTORY</span>
        <span className="live-time">• UPDATED <Control as="span" id="updateTime">--:--:--</Control></span>
      </div>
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
