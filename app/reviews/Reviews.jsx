'use client'

import { useServices } from '../Runtime'
import {useState, useEffect, useContext} from 'react'
import {Ready} from '../Runtime'

const ratings = [5,4,3,2,1]

function productImage(value,services) {
  try {
    const url = new URL(value)
    if(url.origin===new URL(services.reviewClient.supabaseUrl).origin &&
       url.pathname.startsWith('/storage/v1/object/public/images/')) return url.href
  } catch { return null }
}

function Summary({reviews}) {
  const rated = reviews.filter(v=>ratings.includes(v.rating))
  const average = rated.length ? (rated.reduce((n,v)=>n+v.rating,0)/rated.length).toFixed(1)+' / 5' : 'No ratings yet'
  return <div id="ratingStats" className="kpanel">
    <div className="score"><strong>{average}</strong><span>{reviews.length} published reviews</span></div>
    {rated.length>0 && ratings.map(stars=>{
      const count = rated.filter(v=>v.rating===stars).length
      return <label key={stars}>{stars} ★ <progress value={count} max={rated.length}/> {count}</label>
    })}
  </div>
}

function Review({review:v}) {
  const services=useServices()
  const image = v.image_url && productImage(v.image_url,services)
  return <article className="reviewTile">
    <div className="kline"><strong>{v.customer_name||'Customer'}</strong>
      <span className="stars">{ratings.includes(v.rating)?'★'.repeat(v.rating):'Unrated'}</span>
    </div>
    {v.verified && <span className="kstock">Verified purchase</span>}
    <blockquote>{v.feedback}</blockquote>
    <small>{[v.game,v.date_added].filter(Boolean).join(' · ')}</small>
    {v.staff_response && <p className="response">Store reply · {v.staff_response}</p>}
    {image && <img src={image} alt="Product image" loading="lazy"/>}
  </article>
}

export default function Reviews() {
  const services=useServices()
  const ready=useContext(Ready)
  const [reviews,setReviews]=useState(null)
  const [failed,setFailed]=useState(false)
  const [query,setQuery]=useState('')
  const [rating,setRating]=useState('')
  const [sort,setSort]=useState('Newest')
  useEffect(()=>{
    if(!ready)return
    let current=true
    async function load(){
      try {
        const {data,error}=await services.reviewClient.rpc(services.labSupport?'kez_lab_reviews':'kez_reviews')
        if(error || !Array.isArray(data))throw Error()
        if(current)setReviews(data)
      } catch { if(current)setFailed(true) }
    }
    load()
    return ()=>{current=false}
  },[ready])
  const q=query.trim().toLowerCase()
  const rows=reviews?.filter(v=>(!rating||v.rating===Number(rating)) &&
    [v.feedback,v.game,v.item_id].join(' ').toLowerCase().includes(q))
  if(sort!=='Newest') rows?.sort((a,b)=>(sort==='Highest rating'?-1:1)*(a.rating-b.rating))
  return <div className="container trust">
    <a href="index.html" className="back-link">← Back to Marketplace</a>
    <div className="header"><h1>Customer <span>reviews</span></h1>
      <p>Verified purchase badges are matched to completed orders.</p>
    </div>
    {reviews && <Summary reviews={reviews}/>}
    <div className="kbar">
      <label>Search reviews<input type="search" id="reviewQuery" placeholder="Game or feedback" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label>Rating<select id="reviewStars" value={rating} onChange={e=>setRating(e.target.value)}>
        <option value="">All ratings</option>{ratings.map(n=><option key={n}>{n}</option>)}
      </select></label>
      <label>Sort by<select id="reviewSort" value={sort} onChange={e=>setSort(e.target.value)}>
        <option>Newest</option><option>Highest rating</option><option>Lowest rating</option>
      </select></label>
      <a className="kbtn" href="vouch.html">Write a review</a>
    </div>
    <div id="reviewsGrid" className="reviews-grid">
      {failed ? <p role="alert">Error loading reviews. <button onClick={()=>location.reload()}>Retry</button></p> :
        !rows ? 'Loading reviews...' : rows.length ? rows.map(v=><Review key={v.id} review={v}/>) :
        reviews.length?'No matching reviews.':'No reviews yet.'}
    </div>
  </div>
}
