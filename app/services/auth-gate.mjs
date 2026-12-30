export const messages = {
  paused: 'Sign-in, password resets and account changes are paused. Blocked requests will not be sent automatically. Check again after maintenance, then submit a new request.',
  unavailable: 'We could not check account availability. Your request was not sent. Check your connection and try again.',
  uncertain: 'We could not confirm your account request. We will not resend it automatically. Check your account or inbox before trying again.'
}

// Keep the page closed once it sees maintenance. Never retain a request for replay.
export function createAuthGate(send, notify) {
  let paused = false
  function stop(reason) {
    if (reason === 'paused') paused = true
    const code = paused ? 'paused' : reason
    notify(code)
    // A terminal client response prevents Auth SDK retries on transient HTTP errors.
    return Response.json({message: messages[code], code: 'kez_' + code}, {status: 409})
  }
  async function status() {
    try {
      const r = await send('/api/browser-config', {
        headers:{'X-Auth-Drill':'1'}, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000)
      })
      if (r.headers.get('X-KEZ-Maintenance') === '1') return 'paused'
      if (r.ok && typeof (await r.json()).inventoryPreview === 'boolean') return 'open'
    } catch {}
    return 'unavailable'
  }
  async function guarded(input, init) {
    const method = (init?.method || input.method || 'GET').toUpperCase()
    if (['GET','HEAD'].includes(method) || !new URL(input.url || input).pathname.startsWith('/auth/v1/'))
      return send(input, init)
    if (paused) return stop('paused')
    const state = await status()
    if (paused || state !== 'open') return stop(state)
    try {
      const response = await send(input, init)
      if (response.headers.get('X-KEZ-Maintenance') === '1') return stop('paused')
      if (response.status < 500) return response
    } catch {}
    // Only repeat the read-only check if a freeze started during the write.
    return stop(await status() === 'paused' ? 'paused' : 'uncertain')
  }
  return {fetch: guarded, pause: () => { paused = true; notify('paused') }}
}

export const authGate = createAuthGate((...args) => fetch(...args), detail =>
  window.dispatchEvent(new CustomEvent('kez-auth-status', {detail})))
export const authTransport = {fetch: authGate.fetch}
