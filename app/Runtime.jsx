'use client'

import { useEffect, useState } from 'react'

// Keep classic script dependencies ordered until their callers move to React.
const sources = [
  '/activity.js', '/stock.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  '/api/browser-config', '/marketplace-client.js', '/store-controls.js',
  '/sandbox-store.js', '/support-client.js', '/store-runtime.js'
]

function load(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = reject
    document.body.appendChild(script)
  })
}

let startup
export default function Runtime({children}) {
  const [status, setStatus] = useState('loading')
  useEffect(() => {
    startup ??= sources.reduce((ready, src) => ready.then(() => load(src)), Promise.resolve())
    startup.then(() => setStatus('ready'), () => setStatus('failed'))
  }, [])
  return <>
    <div style={{display: "contents"}} inert={status !== "ready"}>{children}</div>
    {status === "failed" ? <div role="alert">Store could not load. <button onClick={() => location.reload()}>Retry</button></div> : null}
  </>
}
