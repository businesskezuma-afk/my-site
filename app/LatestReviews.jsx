'use client'

import {useStoreView} from './useStoreView'

export default function LatestReviews(){
  const rows=useStoreView('vouches',null)
  return <div id="vouchesGrid" className="vouches-grid">
    {!rows?.length?<div style={{color:rows===false?'#ff5f56':'var(--muted)',fontSize:11,gridColumn:'1/-1',textAlign:'center',padding:20}}>
      {rows===null?'Loading vouches...':rows===false?'Reviews are temporarily unavailable. Please try again later.':'No vouches available yet.'}
    </div>:rows.map(v=><div key={v.id} className="vouch-card">
      <div>
        <div className="vouch-header">
          <span className="vouch-name">{v.customer_name}</span>
          <span className="vouch-stars">{[1,2,3,4,5].includes(v.rating)?'★'.repeat(v.rating):'Unrated'}</span>
        </div>
        <div className="vouch-game">{v.game} {v.verified?'· Verified purchase':''}</div>
        <div className="vouch-feedback">“{v.feedback}”</div>
      </div>
      <div className="vouch-date">{v.date_added}</div>
    </div>)}
  </div>
}
