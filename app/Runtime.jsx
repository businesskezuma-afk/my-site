'use client'

import { createContext, useEffect, useState } from 'react'

// Keep classic script dependencies ordered until their callers move to React.
const client = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  '/api/browser-config', '/marketplace-client.js'
]
const store = ['/store-controls.js', '/sandbox-store.js', '/support-client.js']
const scripts = {
  home: ['/activity.js', '/stock.js', ...client, ...store, '/store-runtime.js'],
  admin: ['/stock-admin.js', '/activity.js', '/operations.js', ...client, ...store, '/admin-runtime.js'],
  'admin-chat': [...client, '/staff-session.js', '/support-client.js'],
  reviews: [...client, '/review-client.js'],
  vouch: [...client, '/review-client.js', '/support-client.js']
}

export const Ready = createContext(false)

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
export default function Runtime({children, page='home'}) {
  const [status, setStatus] = useState('loading')
  useEffect(() => {
    startup ??= scripts[page].reduce((ready, src) => ready.then(() => load(src)), Promise.resolve())
    startup.then(() => setStatus('ready'), () => setStatus('failed'))
  }, [page])
  return <>
    <div style={{display: "contents"}} inert={status !== "ready"}><Ready.Provider value={status==='ready'}>{children}</Ready.Provider></div>
    {status === "failed" ? <div role="alert">Page could not load. <button onClick={() => location.reload()}>Retry</button></div> : null}
  </>
}
