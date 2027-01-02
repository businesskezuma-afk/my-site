'use client'
import {Control,useField} from './Control'


import {useEffect} from 'react'
import {set} from './services/fields'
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
  <Control as="select" id="currencySelect" className="currency-select" onChange={event => services.changeCurrency(event.target.value)} title="Select Currency">
    <option value="PHP">₱ PHP</option>
    <option value="USD">$ USD</option>
  </Control>
  <Control as="button" id="authNavBtn" className="auth-nav-btn">👤 Login</Control>
  <Control as="button" className="theme-toggle-btn" id="themeToggleBtn" onClick={() => services.toggleTheme()} title="Toggle Dark/Light Mode">
    🌙 Dark Mode
  </Control>
</div>

</div></header>
  )
}

export function CatalogControls() {
  const {category='all'}=useField('filters')
  useEffect(()=>{
    function dismiss(e){if(!e.target.closest('.search-box'))set('suggestionsDropdown','display','none')}
    document.addEventListener('click',dismiss)
    return ()=>document.removeEventListener('click',dismiss)
  },[])
  const availability=useStoreView('availability','checking')
  const suggestions=useStoreView('suggestions',[])
  const services=useServices()
  return <>
  <div className="catalog-heading" id="catalog"><h2>Browse listings</h2>{!['checking','unavailable'].includes(availability)&&<span>Live inventory</span>}</div>
  {['checking','unavailable'].includes(availability)?null:<>
  <div className="search-section">
    <div className="search-row">
      <div className="search-box">
        <Control as="input" type="text" id="searchInput" onKeyDown={e=>{if(e.key==="Enter")services.searchAccounts()}} className="search-input" placeholder="Search account, item, game, netflix, tiktok, price..." autoComplete="off" onInput={() => services.handleSearchInput()} />
        <Control as="button" id="clearButton" className="clear-btn" aria-label="Clear search" onClick={() => services.clearSearch()}>×</Control>
        <Control as="div" id="suggestionsDropdown" className="suggestions-dropdown">
          {suggestions.map(item=><div key={item.id} className="suggestion-item" data-value={item.id} onClick={()=>services.selectSuggestion(item.id)}>
            <div><b>{item.id}</b> - {item.account||item.dgPlatform||item.game}</div><span>{item.game}</span>
          </div>)}
        </Control>
      </div>
      <button className="search-btn" onClick={() => services.searchAccounts()}>🔎 SEARCH</button>
    </div>
    <div className="search-hint">Try: brainrot • admin • netflix • tiktok • minecraft • fruit</div>
  </div>

  <div className="controls-row">
    <div className="category-buttons" id="categoryButtonsContainer">
      <button className={'category-btn'+(category==='all'?' active':'')} onClick={()=>services.selectCategory('all')}>ALL (<Control as="span" id="countAll">0</Control>)</button>
      <button className={'category-btn'+(category==='steal an egg'?' active':'')} onClick={()=>services.selectCategory('steal an egg')}>STEAL AN EGG (<Control as="span" id="countEgg">0</Control>)</button>
      <button className={'category-btn'+(category==='steal a brainrot'?' active':'')} onClick={()=>services.selectCategory('steal a brainrot')}>STEAL A BRAINROT (<Control as="span" id="countBrainrot">0</Control>)</button>
      <button className={'category-btn'+(category==='blox fruits'?' active':'')} onClick={()=>services.selectCategory('blox fruits')}>BLOX FRUITS (<Control as="span" id="countBlox">0</Control>)</button>
      <button className={'category-btn'+(category==='minecraft'?' active':'')} onClick={()=>services.selectCategory('minecraft')}>MINECRAFT (<Control as="span" id="countMinecraft">0</Control>)</button>
      <button className={'category-btn'+(category==='robux via username'?' active':'')} onClick={()=>services.selectCategory('robux via username')}>ROBUX VIA USERNAME (<Control as="span" id="countRobux">0</Control>)</button>
      <button className={'category-btn'+(category==='digital goods'?' active':'')} onClick={()=>services.selectCategory('digital goods')}>DIGITAL GOODS (<Control as="span" id="countDigital">0</Control>)</button>
    </div>

    <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
      <Control as="select" id="typeFilterSelect" className="sort-select" onChange={event => services.changeTypeFilter(event.target.value)}>
        <option value="all">ALL TYPES</option>
        <option value="Account">ACCOUNTS ONLY</option>
        <option value="Item">ITEMS ONLY</option>
      </Control>

      <div className="sort-wrapper">
        <Control as="select" id="sortSelect" className="sort-select" defaultValue="default" onChange={event => services.changeSort(event.target.value)}><option value="newest">Newest listings</option>
          <option value="default">SORT: DEFAULT</option>
          <option value="low">PRICE: LOW TO HIGH</option>
          <option value="high">PRICE: HIGH TO LOW</option>
        </Control>
      </div>
    </div>
  </div>
  </>}
  </>
}

export function Announcements() {
  const {toasts=[]}=useField('notifications')
  const services=useServices()
  return <>
<div id="toastContainer">{toasts.map(t=><div key={t.id} className={'toast-banner'+(t.fading?' fade-out':'')}><span style={{fontSize:16}}>{t.icon}</span> {t.message}</div>)}</div>

<Control as="div" id="announcementModal" className="announcement-overlay">
  <div className="announcement-box">
    <button className="announcement-close" onClick={() => services.closeAnnouncementModal()}>×</button>
    <div className="announcement-icon">📢</div>
    <div className="announcement-title">Official Announcement</div>
    <Control as="div" id="announcementTextContent" className="announcement-text">Loading announcement...</Control>
    <button className="announcement-btn" onClick={() => services.closeAnnouncementModal()}>GOT IT / CLOSE</button>
  </div>
</Control>
  </>
}
