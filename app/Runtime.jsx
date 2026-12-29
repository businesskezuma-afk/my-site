'use client'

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
    routes[page](),fetch('/api/browser-config',{cache:'no-store'})
  ])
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
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let mounted=true
    if(!starts.has(page))starts.set(page,start(page))
    starts.get(page).then(value=>{if(mounted)setServices(value)},()=>{if(mounted)setFailed(true)})
    return ()=>{mounted=false}
  },[page])
  return <Services.Provider value={services}>
    <div style={{display:'contents'}} inert={!services} data-marketplace={services?'ready':'loading'}>
      <Ready.Provider value={!!services}>{children}</Ready.Provider>
    </div>
    {failed&&<div role="alert">Page could not load. <button onClick={()=>location.reload()}>Retry</button></div>}
  </Services.Provider>
}
