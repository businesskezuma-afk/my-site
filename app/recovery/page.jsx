'use client'
import {useEffect,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import Recovery from '../Recovery'

// Standalone customer session only on the inventory integration Preview.
export default function RecoveryPreview(){
  const [client,setClient]=useState(null)
  const [ready,setReady]=useState(false)
  const [notice,setNotice]=useState('Checking sandbox…')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    let active=true
    async function start(){
      const config=await (await fetch('/api/browser-config',{cache:'no-store'})).json()
      if(!config.inventoryPreview||!config.labSupport||!config.labPublicKey)throw Error()
      if(!active)return
      setClient(createClient('https://hbldnqkdsigpidachkps.supabase.co',config.labPublicKey,{auth:{
        persistSession:false,detectSessionInUrl:false,storageKey:'sandbox-recovery'
      }}))
      setNotice('Use a verified sandbox customer account.')
    }
    start().catch(()=>{if(active)setNotice('Available only on the inventory integration Preview.')})
    return ()=>{active=false}
  },[])
  async function login(e){
    e.preventDefault()
    if(busy)return
    const form=e.currentTarget
    const fields=new FormData(form)
    setBusy(true)
    try{
      const {data,error}=await client.auth.signInWithPassword({email:fields.get('email'),password:fields.get('password')})
      if(error||!data.session)throw Error()
      setReady(true);setNotice('Sandbox session active. Refreshing signs you out.')
    }catch{form.reset();setNotice('Sign-in failed. Check the sandbox credentials.')}
    finally{setBusy(false)}
  }
  return <main style={{background:'#081210',color:'#e4fff6',minHeight:'100vh',padding:'5vw',fontFamily:'system-ui'}}>
    <section style={{maxWidth:540,margin:'auto'}}>
      <strong style={{color:'#69deb2'}}>KEZRBLX / SANDBOX</strong>
      <h1>Order recovery</h1>
      <p role="status">{notice}</p>
      {client&&!ready&&<form onSubmit={login}>
        <label>Email<input type="email" required name="email" autoComplete="username"/></label>
        <label>Password<input type="password" name="password" required autoComplete="current-password"/></label>
        <button disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
      </form>}
      {ready&&<><Recovery client={client}/><button onClick={async()=>{try{await client.auth.signOut({scope:'local'})}finally{location.reload()}}}>Sign out</button></>}
      <style>{`body{margin:0}main input,main button{display:block;width:100%;box-sizing:border-box;border:1px solid #285d4e;border-radius:8px;padding:12px;font-size:16px;background:#10211e;color:white;margin:6px 0 16px}main button{background:#69deb2;color:#061711;cursor:pointer;font-weight:bold}`}</style>
    </section>
  </main>
}
