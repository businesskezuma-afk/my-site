'use client'

import {useStoreView} from './useStoreView'
import { useServices } from './Runtime'
export function Navigation() {
  const services=useServices()
  return (
<header className="store-nav">
<div className="nav-inner">
<a className="brand" href="#"><span className="brand-mark">K</span>KEZ<span>RBLX</span></a>
<nav className="nav-links">
<a href="#catalog">Marketplace</a>
<a href="#reviews">Reviews</a>
<a href="#faq">FAQ</a>
<a href="#support">Support</a>
</nav>

<div className="top-controls-wrapper">
  <select id="currencySelect" className="currency-select" onChange={event => services.changeCurrency(event.target.value)} title="Select Currency">
    <option value="PHP">₱ PHP</option>
    <option value="USD">$ USD</option>
  </select>
  <button id="authNavBtn" className="auth-nav-btn">👤 Login</button>
  <button className="theme-toggle-btn" id="themeToggleBtn" onClick={() => services.toggleTheme()} title="Toggle Dark/Light Mode">
    🌙 Dark Mode
  </button>
</div>

</div></header>
  )
}

export function CatalogControls() {
  const suggestions=useStoreView('suggestions',[])
  const services=useServices()
  return <>
  <div className="catalog-heading" id="catalog"><h2>Browse listings</h2><span>Live inventory</span></div>
  <div className="search-section">
    <div className="search-row">
      <div className="search-box">
        <input type="text" id="searchInput" className="search-input" placeholder="Search account, item, game, netflix, tiktok, price..." autoComplete="off" onInput={() => services.handleSearchInput()} />
        <button id="clearButton" className="clear-btn" aria-label="Clear search" onClick={() => services.clearSearch()}>×</button>
        <div id="suggestionsDropdown" className="suggestions-dropdown">
          {suggestions.map(item=><div key={item.id} className="suggestion-item" data-value={item.id} onClick={()=>services.selectSuggestion(item.id)}>
            <div><b>{item.id}</b> - {item.account||item.dgPlatform||item.game}</div><span>{item.game}</span>
          </div>)}
        </div>
      </div>
      <button className="search-btn" onClick={() => services.searchAccounts()}>🔎 SEARCH</button>
    </div>
    <div className="search-hint">Try: brainrot • admin • netflix • tiktok • minecraft • fruit</div>
  </div>

  <div className="controls-row">
    <div className="category-buttons" id="categoryButtonsContainer">
      <button className="category-btn active" onClick={event => services.selectCategory('all', event.currentTarget)}>ALL (<span id="countAll">0</span>)</button>
      <button className="category-btn" onClick={event => services.selectCategory('steal an egg', event.currentTarget)}>STEAL AN EGG (<span id="countEgg">0</span>)</button>
      <button className="category-btn" onClick={event => services.selectCategory('steal a brainrot', event.currentTarget)}>STEAL A BRAINROT (<span id="countBrainrot">0</span>)</button>
      <button className="category-btn" onClick={event => services.selectCategory('blox fruits', event.currentTarget)}>BLOX FRUITS (<span id="countBlox">0</span>)</button>
      <button className="category-btn" onClick={event => services.selectCategory('minecraft', event.currentTarget)}>MINECRAFT (<span id="countMinecraft">0</span>)</button>
      <button className="category-btn" onClick={event => services.selectCategory('digital goods', event.currentTarget)}>DIGITAL GOODS (<span id="countDigital">0</span>)</button>
    </div>

    <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
      <select id="typeFilterSelect" className="sort-select" onChange={event => services.changeTypeFilter(event.target.value)}>
        <option value="all">ALL TYPES</option>
        <option value="Account">ACCOUNTS ONLY</option>
        <option value="Item">ITEMS ONLY</option>
      </select>

      <div className="sort-wrapper">
        <select id="sortSelect" className="sort-select" defaultValue="default" onChange={event => services.changeSort(event.target.value)}><option value="newest">Newest listings</option>
          <option value="default">SORT: DEFAULT</option>
          <option value="low">PRICE: LOW TO HIGH</option>
          <option value="high">PRICE: HIGH TO LOW</option>
        </select>
      </div>
    </div>
  </div>
  </>
}

export function Announcements() {
  const services=useServices()
  return <>
<div id="toastContainer"></div>

<div id="announcementModal" className="announcement-overlay">
  <div className="announcement-box">
    <button className="announcement-close" onClick={() => services.closeAnnouncementModal()}>×</button>
    <div className="announcement-icon">📢</div>
    <div className="announcement-title">Official Announcement</div>
    <div id="announcementTextContent" className="announcement-text">Loading announcement...</div>
    <button className="announcement-btn" onClick={() => services.closeAnnouncementModal()}>GOT IT / CLOSE</button>
  </div>
</div>
  </>
}
