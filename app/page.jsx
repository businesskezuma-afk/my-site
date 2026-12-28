import { readFileSync } from 'node:fs'
import Listings from './Listings'
import Hero from './Hero'
import { Navigation, CatalogControls, Announcements } from './Controls'
import Runtime from './Runtime'

// Only static repository fragments are read here, never customer input.
function Dialogs() {
  const markup = readFileSync('app/dialogs.html','utf8')
  return <div style={{display:'contents'}} dangerouslySetInnerHTML={{__html:markup}} />
}

export default function Storefront() {
  return <Runtime>
    <Navigation />
    <Announcements />
    <Hero />
    <div className="container">
  <div className="trust-badges-grid">
    <div className="trust-badge-card">
      <div className="trust-icon">🛡️</div>
      <div className="trust-info">
        <h4>100% Legit & Trusted</h4>
        <p>Verified customer vouches and secure transactions.</p>
      </div>
    </div>
    <div className="trust-badge-card">
      <div className="trust-icon">⚡</div>
      <div className="trust-info">
        <h4>Instant Delivery</h4>
        <p>Account details provided right after completion.</p>
      </div>
    </div>
    <div className="trust-badge-card">
      <div className="trust-icon">💬</div>
      <div className="trust-info">
        <h4>24/7 Live Support</h4>
        <p>Direct assistance via Facebook Messenger anytime.</p>
      </div>
    </div>
  </div>

  <div className="live-ticker">
    <span className="ticker-badge">Store notice</span>
    <span id="tickerText">Check current availability before ordering.</span>
  </div>

      <CatalogControls />
      <Listings />
    </div>
    <Dialogs />
  </Runtime>
}
