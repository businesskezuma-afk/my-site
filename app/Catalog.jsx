'use client'
import {useField} from './Control'


import { useServices } from './Runtime'
import { useStoreView } from './useStoreView'

const fields = {
  'robux via username': [],
  'steal an egg': [['Money','money'],['Money/s','moneyPerSecond'],['Speed','speed']],
  'steal a brainrot': [['Money','money'],['Steals','steals'],['Rebirth','rebirth']],
  'blox fruits': [['Level','level'],['Bounty','bounty'],['Fruit','fruit'],['Fighting Style','fightingStyle'],['Race','race']],
  minecraft: [['Access','mcAccess'],['Platform','mcPlatform'],['Rank','mcRank'],['Capes / Items','mcCapes']],
  'digital goods': [['Platform','dgPlatform'],['Inclusions','dgInclusions'],['Account Info','account']]
}

function Details({product, overview=false}) {
  const {account, game, item} = product
  const entries = (fields[game] || []).map(([label,key])=>[label,account[key]])
  if(fields[game] && game!=='digital goods') entries.unshift([item?'Product':'Username',account.account])
  const admin = String(account.adminpanel).trim().toLowerCase()
  if(game==='steal a brainrot' && (admin==='true'||(!overview && admin==='false'))) entries.push(['🛠️ Admin Panel',admin.toUpperCase()])
  return <div className="details-box" style={overview?{marginBottom:0}:undefined}>
    {entries.filter(([,value])=>String(value??'').trim()).map(([label,value])=>
      <div key={label} className="detail-row"><span className="detail-label">{label}</span><span className="detail-value">{String(value)}</span></div>)}
  </div>
}

function Thumbnail({url,overview=false}) {
  const services=useServices()
  if(!url)return null
  return <div className="clickable-thumb" data-value={url} onClick={()=>services.openImageModal(url)}
    style={{marginBottom:12,borderRadius:9,overflow:'hidden',height:overview?130:140,background:'var(--surface-soft)'}}>
    <img src={url} alt={overview?'Preview':'Screenshot'} style={{width:'100%',height:'100%',objectFit:'cover'}}/>
  </div>
}

export function Badge({stock}) {
  return <span className={'kstock '+stock.tone}>{stock.text}</span>
}

function Card({product}) {
  const services=useServices()
  const {account:a, item, stock, saved, recent, price, oldPrice, savings, available} = product
  const featured = String(a.featured)==='true'
  return <div className={'account-card'+(featured?' featured':'')}>
    <button className={'wishlist-btn'+(saved?' active':'')} data-value={a.id} title="Save to Wishlist"
      onClick={()=>services.toggleWishlist(a.id)}>{saved?'❤️':'🤍'}</button>
    <div className="card-content-wrapper">
      <Thumbnail url={a.image_url}/>
      <div className="card-top">
        <span className="game-badge">{a.game||'Unknown Game'}</span>
        <div className="card-badges">
          {featured && <span className="featured-badge">⭐ FEATURED</span>}
          <span className="type-badge">{a.listing_type||'Account'}</span>
          {!item && <span className="available-badge">AVAILABLE</span>}
          {recent && <span className="account-new-badge">🆕 NEW</span>}
        </div>
      </div>
      <div className="account-id-row"><span className="account-id-label">ITEM / ACCOUNT ID</span></div>
      <div className="account-id">{a.id}</div>
      {item && <Badge stock={stock}/>}
      <Details product={product}/>
      <div className="price-box"><span className="price-label">PRICE</span>
        {oldPrice ? <div className="price-values-wrapper">
          <span className="old-price">{oldPrice}</span>
          <span className="price-value">{price}</span>
          <span className="save-badge">Save {savings}</span>
        </div> : <span className="price-value">{price}</span>}
      </div>
    </div>
    <button className="buy-btn" disabled={!available} data-value={a.id} onClick={()=>services.openCheckoutModal(a.id)}>{!available&&product.game==='robux via username'?'Unavailable':'View details & checkout →'}</button>
  </div>
}

export function Catalog() {
  const services=useServices()
  const {products,page,total}=useStoreView('catalog',{products:null,page:1,total:0})
  const state=useStoreView('availability','checking')
  if(state==='checking')return <div className="empty-state" role="status">Checking inventory...</div>
  if(state==='unavailable')return <div className="empty-state" role="status">
    <div className="empty-state-title">Inventory temporarily unavailable</div>
    <p>We couldn't load the listings. Please try again in a moment.</p>
    <button className="btn primary" onClick={()=>services.retryStore()}>Retry</button>
  </div>
  const pages=[...new Set([1,page-1,page,page+1,total])].filter(n=>n>0&&n<=total)
  return <>
    <div id="accountGrid" className="account-grid">
      {products?.length===0 && <div className="empty-state"><div className="empty-state-title">No listings found</div></div>}
      {products?.map(p=><Card key={p.account.id} product={p}/>)}
    </div>
    <div id="paginationContainer" className="pagination-container" style={{display:total>1?'flex':'none'}}>
      {total>1 && <>
        <button className="page-btn" disabled={page===1} onClick={()=>services.changePage(1)}>First</button>
        {pages.map(n=><button key={n} className={'page-btn'+(page===n?' active':'')} onClick={()=>services.changePage(n)}>{n}</button>)}
        <button className="page-btn" disabled={page===total} onClick={()=>services.changePage(total)}>Last</button>
      </>}
    </div>
  </>
}

export function Overview() {
  const current=useField('liveBadge').stock
  const product=useStoreView('overview',null)
  const a=product?.account
  return <div id="checkoutItemPreviewContent">
    {a && <div key={a.id} style={{display:'contents'}}>
      <Thumbnail url={a.image_url} overview/>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
        <span className="game-badge" style={{maxWidth:'100%'}}>{a.game}</span>
        {product.item?<Badge stock={current||product.stock}/>:<span className="available-badge">AVAILABLE</span>}
      </div>
      <div style={{fontSize:13,fontWeight:900,color:'var(--text)',marginBottom:10}}>ID: {a.id}</div>
      <Details product={product} overview/>
      {product.game==='digital goods' && !product.item && a.product_description?.trim() &&
        <section className="product-description"><h3>Product Description</h3><p tabIndex={0}>{a.product_description}</p></section>}
    </div>}
  </div>
}
