'use client'
import {useState,useRef} from 'react'

export default function Ownership({client,admin}){
  const [files,setFiles]=useState([])
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const ticket=useRef(null)
  async function run(fn){
    if(lock.current||!client)return
    lock.current=true
    setBusy(true)
    setMessage('')
    try{await fn()}catch{
      setFiles([])
      setMessage(admin?'Transfer not confirmed. Check MFA, case details and pending mail before retrying.':'Access unavailable. Sign in and refresh your files.')
    }finally{lock.current=false;setBusy(false)}
  }
  async function list(){
    const {data,error}=await client.rpc('kez_my_files')
    if(error)throw error
    setFiles(data)
    if(!data.length)setMessage('No private files available.')
  }
  async function download(id){
    const {data}=await client.auth.getSession()
    if(!data.session)throw Error()
    const response=await fetch('/api/private-file?id='+encodeURIComponent(id),{
      headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store',redirect:'error'
    })
    if(!response.ok||response.headers.get('content-type')!=='application/octet-stream')throw Error()
    const url=URL.createObjectURL(await response.blob())
    const link=document.createElement('a')
    link.href=url
    link.download='order-file.bin'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
    setMessage('Download started.')
  }
  function submit(e){
    e.preventDefault()
    const form=e.currentTarget
    const fields=Object.fromEntries(new FormData(form))
    if(!fields.verified||fields.prior===fields.replacement||!confirm('Transfer this historical order and revoke the previous customer’s file access?'))return
    run(async()=>{
      const key=JSON.stringify(fields)
      if(ticket.current?.key!==key)ticket.current={key,id:crypto.randomUUID()}
      const {data,error}=await client.rpc('kez_transfer_history',{...fields,verified:true,ticket:ticket.current.id})
      if(error||!['Transferred','Already processed'].includes(data))throw Error()
      setMessage(data+'. Refresh order history.')
      form.reset()
    })
  }
  return <details>
    <summary>{admin?'Transfer a verified historical order':'Private order files'}</summary>
    {admin?<form onSubmit={submit}>
      <p>Use only for approved historical claims. Verify both identities and the original payment independently.</p>
      {Object.entries({record_id:'Order database UUID',prior:'Previous customer UUID',replacement:'Replacement customer UUID'}).map(([name,label])=>
        <label key={name}>{label}<input name={name} required pattern="[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}" /></label>)}
      <label>Case reference<input name="evidence" required pattern="CASE-[A-Z0-9\-]{6,40}" placeholder="CASE-ABC123"/></label>
      <label><input name="verified" type="checkbox" required/> I verified the transfer and payment records.</label>
      <button disabled={busy}>Transfer ownership</button>
    </form>:<>
      <button type="button" disabled={busy} onClick={()=>run(list)}>Refresh files</button>
      {files.map(f=><article key={f.file_id}>{f.order_code} <button type="button" disabled={busy} onClick={()=>run(()=>download(f.file_id))}>Download</button></article>)}
    </>}
    <p role="status">{busy?'Checking…':message}</p>
  </details>
}
