import {Control} from './Control'
import Dashboard from './Dashboard'
import SupportWidget from './SupportWidget'
import Checkout from './Checkout'
import Authentication from './Authentication'
import Listings from './Listings'
import Hero from './Hero'
import { Navigation, CatalogControls, Announcements } from './Controls'
import Runtime from './Runtime'

export default function Storefront() {
  return <Runtime>
    {['store-base','storefront','support','market'].map(name =>
      <link key={name} rel="stylesheet" precedence="page" href={'/'+name+'.css'} />
    )}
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

  <Control as="div" id="storeNotice" className="live-ticker">
    <span className="ticker-badge">Store notice</span>
    <Control as="span" id="tickerText">Check current availability before ordering.</Control>
  </Control>

      <CatalogControls />
      <Listings />
    </div>
    <Authentication />
    <Dashboard />
    <SupportWidget />
    <Checkout />
  </Runtime>
}
