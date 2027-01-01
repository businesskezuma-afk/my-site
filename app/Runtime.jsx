'use client'

import {authGate,messages} from './services/auth-gate.mjs'
import {useField} from './Control'
import {createContext,useContext,useEffect,useState} from 'react'

const routes={
  home:()=>import('./services/store'),
  admin:()=>import('./services/admin'),
  'admin-chat':()=>import('./services/staff-session'),
  reviews:()=>import('./services/review-client'),
  vouch:()=>import('./services/review-client')
}

export const Ready=createContext(false)
const Services=createContext(null)
export const useServices=()=>useContext(Services)

async function start(page){
  const [module,response]=await Promise.all([
    routes[page](),fetch('/api/browser-config',{cache:'no-store',signal:AbortSignal.timeout?.(10000)})
  ])
  if(response.headers.get('X-KEZ-Maintenance')==='1')return null
  if(!response.ok)throw Error('Configuration unavailable')
  return module.default(await response.json())
}

// Each exported page has its own document. Share startup across React Strict Mode effects.
const starts=new Map()
export default function Runtime({children,page='home'}){
  const {theme,scrollTop}=useField('appearance')
  const {enabled}=useField('sandbox')
  useEffect(()=>{
    if(theme)document.documentElement.dataset.theme=theme
  },[theme])
  useEffect(()=>{
    if(enabled&&page==='home')document.body.classList.add('inventory-preview')
    return ()=>document.body.classList.remove('inventory-preview')
  },[enabled,page])
  const [services,setServices]=useState(null)
  useEffect(()=>services?.connect?.(),[services])
  useEffect(()=>{
    if(scrollTop)window.scrollTo({top:0,behavior:'smooth'})
  },[scrollTop])
  useEffect(()=>{
    if(page!=='home')return
    function checkLink(){
      const params=new URLSearchParams(location.hash.slice(1))
      if(params.has('token_hash')||params.has('error'))location.reload()
    }
    window.addEventListener('hashchange',checkLink)
    return ()=>window.removeEventListener('hashchange',checkLink)
  },[page])
  const [paused,setPaused]=useState(false)
  const [warning,setWarning]=useState('')
  useEffect(()=>{
    function notice({detail}){
      if(detail==='paused')setPaused(true)
      else setWarning(messages[detail])
    }
    window.addEventListener('kez-auth-status',notice)
    return ()=>window.removeEventListener('kez-auth-status',notice)
  },[])
  useEffect(()=>{
    if(!services||paused)return
    const controller=new AbortController()
    async function check(){
      try{
        const r=await fetch('/api/browser-config',{cache:'no-store',signal:controller.signal})
        if(r.headers.get('X-KEZ-Maintenance')==='1')authGate.pause()
      }catch{}
    }
    const timer=setInterval(check,30000)
    window.addEventListener('online',check)
    window.addEventListener('pageshow',check)
    return ()=>{clearInterval(timer);controller.abort();window.removeEventListener('online',check);window.removeEventListener('pageshow',check)}
  },[services,paused])
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let mounted=true
    if(!starts.has(page))starts.set(page,start(page))
    starts.get(page).then(value=>{if(mounted){if(value===null)setPaused(true);else setServices(value)}},()=>{if(mounted)setFailed(true)})
    return ()=>{mounted=false}
  },[page])
  if(failed)return <main role="alert" style={{padding:'12vh 6vw',textAlign:'center'}}>
    <h1>Store temporarily unavailable</h1>
    <p>We couldn't connect to the store. Please try again in a moment.</p>
    <button className="btn primary" onClick={()=>location.reload()}>Retry</button>
  </main>
  if(paused)return <main role="status" style={{padding:'12vh 6vw',background:'#091310',color:'white',minHeight:'100vh'}}>
    <h1 style={{color:'#69dbb1'}}>Scheduled maintenance</h1>
    <p>{messages.paused} Check your order history before retrying a payment.</p>
    <button className="btn primary" onClick={()=>location.replace(location.pathname)}>Check again</button>
  </main>
  return <Services.Provider value={services}>
    <div style={{display:'contents'}} inert={!services} data-marketplace={services?'ready':'loading'}>
      <Ready.Provider value={!!services}>{children}</Ready.Provider>
    </div>
    {warning&&<div role="alert" style={{position:'fixed',inset:'12px 12px auto',padding:16,zIndex:2147483647,background:'#09241c',color:'white'}}>
      {warning} <button className="btn" onClick={()=>setWarning('')}>Dismiss</button>
    </div>}
  </Services.Provider>
}
