'use client'

import { useServices } from '../Runtime'
import {useEffect,useState,useRef,useContext} from 'react'
import {Ready} from '../Runtime'

function useOrder(code,ready) {
  const services=useServices()
  const [result,setResult]=useState(null)
  useEffect(()=>{
    if(!ready || !/^ORD-[A-Z0-9]{6,32}$/.test(code)){
      setResult(null)
      return
    }
    let current=true
    async function check(){
      try {
        const history=await services.reviewSupport.call({op:'history'})
        const order=history.find(row=>row.order_id===code)
        if(!current)return
        if(!order)throw Error('❌ Use the original checkout browser or contact support.')
        if(String(order.status).trim().toLowerCase()!=='completed'){
          throw Error("❌ Transaction is not yet completed (Status: "+order.status+"). Must be 'Completed' before submitting a vouch.")
        }
        if(order.inventory_state==='returned')throw Error('Returned items are not eligible.')
        setResult({code,order,message:'✅ Verified & Completed! Item ID: '+order.item_id+' ('+order.price+')'})
      } catch(error) {
        if(current)setResult({code,message:error.message})
      }
    }
    const timer=setTimeout(check,250)
    return ()=>{current=false;clearTimeout(timer)}
  },[code,ready])
  return result?.code===code ? result : null
}

export default function Vouch() {
  const services=useServices()
  const [input,setInput]=useState('')
  const [rating,setRating]=useState(0)
  const [busy,setBusy]=useState(false)
  const [done,setDone]=useState(false)
  const pending=useRef(false)
  const attempt=useRef(null)
  const ready=useContext(Ready)
  const code=input.trim().toUpperCase()
  const result=useOrder(code,ready)
  const game=result?.order ? result.order.game||'General Shop / Items' : ''
  async function submit(event){
    event.preventDefault()
    if(pending.current || done)return
    if(!result?.order || result.order.order_id!==code)return alert("Please enter a valid and 'Completed' Order Code.")
    if(!rating)return alert('Choose a star rating.')
    const fields=new FormData(event.currentTarget)
    const payload={op:'review',code,rating,name:fields.get('name').trim(),feedback:fields.get('feedback').trim()}
    const signature=JSON.stringify(payload)
    if(attempt.current?.signature!==signature)attempt.current={signature,id:crypto.randomUUID()}
    pending.current=true
    setBusy(true)
    try {
      await services.reviewSupport.call({...payload,request:attempt.current.id})
      setDone(true)
    } catch(error) {
      alert('Error submitting vouch: '+error.message)
    } finally {
      pending.current=false
      setBusy(false)
    }
  }
  return <div className="card trust">
    {done ? <div id="successContainer" className="success-msg" style={{display:'block'}}>
      <h3>Thank you for your Vouch! 🎉</h3>
      <p>Your review is awaiting moderation.</p>
      <a href="index.html" className="submit-btn" style={{display:'block',textDecoration:'none',textAlign:'center',lineHeight:'normal'}}>BACK TO MARKETPLACE</a>
    </div> : <div id="formContainer">
      <div className="header-title">SUBMIT YOUR VOUCH</div>
      <div className="header-subtitle">Enter your Order Code to submit a verified review.</div>
      <form id="vouchForm" onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="vouchOrderCode">ORDER CODE (E.G. ORD-XXXXXX)</label>
          <input id="vouchOrderCode" className="form-control" type="text" placeholder="Enter your Order Code here" value={input} onChange={e=>setInput(e.target.value)} disabled={busy} required/>
          <div id="orderPreviewBox" className="preview-box" role="status"
            style={{display:result?'block':'none',color:result?.order?'#00e676':'#ff5f56'}}>{result?.message}</div>
        </div>
        <div className="form-group">
          <label htmlFor="customerName">YOUR NAME (OR FACEBOOK NAME)</label>
          <input id="customerName" type="text" name="name" maxLength={70} className="form-control" placeholder="e.g. John Doe" required disabled={busy}/>
        </div>
        <div className="form-group">
          <label htmlFor="vouchGame">GAME OR ITEM PURCHASED</label>
          <select id="vouchGame" className="form-control" disabled value={game}>
            <option value={game}>{game||'Select game category'}</option>
          </select>
        </div>
        <div className="form-group">
          <label>RATING</label>
          <div className="star-rating-wrapper" id="starContainer">
            {[1,2,3,4,5].map(n=><button key={n} type="button" data-value={n} className={n<=rating?'star selected':'star'}
              aria-label={n+' stars'} aria-pressed={rating===n} disabled={busy} onClick={()=>setRating(n)}>★</button>)}
          </div>
          <input type="hidden" id="vouchRating" value={rating||''}/>
        </div>
        <div className="form-group">
          <label htmlFor="vouchFeedback">FEEDBACK / MESSAGE</label>
          <textarea id="vouchFeedback" name="feedback" maxLength={2000} className="form-control" required disabled={busy}
            placeholder="How was your purchase? Keep contact and payment details private."/>
        </div>
        <button type="submit" className="submit-btn" id="submitBtn" disabled={busy}>{busy?'VERIFYING...':'VERIFY & SUBMIT VOUCH'}</button>
      </form>
    </div>}
    <div><a href="index.html" className="back-link">← Back to Marketplace</a></div>
  </div>
}
