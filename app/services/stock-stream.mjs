// Keep REST polling independent. Retire failed channels before joining the same topic again.
export function watchStock(client, refresh, status, events = globalThis) {
  let current, timer, stopped = false, failures = 0
  const clear = () => clearTimeout(timer)
  function join() {
    if (stopped || current) return
    clear()
    const attempt = current = {}
    const live = () => !stopped && current === attempt
    function retry() {
      if (!live() || attempt.retiring) return
      attempt.retiring = true
      clear()
      status(false)
      void retire(attempt).then(() => {
        if (!live()) return
        current = null
        timer = setTimeout(join, Math.min(30000, 1000 * 2 ** Math.min(5, failures++)))
      })
    }
    attempt.retry = retry
    timer = setTimeout(retry, 12000)
    try {
      attempt.channel = client.channel('kez-stock')
      attempt.channel.on('broadcast', {event:'refresh'}, () => {
        if (live() && !attempt.retiring && attempt.ready) refresh()
      }).subscribe(state => {
        if (!live() || attempt.retiring) return
        if (state === 'SUBSCRIBED' && !attempt.ready) {
          clear()
          failures = 0
          attempt.ready = true
          status(true)
          refresh() // Catch changes between the initial read and subscription.
        } else if (['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state)) retry()
      })
    } catch { retry() }
  }
  async function retire(attempt) {
    if (!attempt?.channel) return
    try { await client.removeChannel(attempt.channel) }
    catch { /* A disconnected transport can already have dropped this channel. */ }
  }
  const offline = () => current?.retry()
  events.addEventListener?.('online', join)
  events.addEventListener?.('offline', offline)
  join()
  return () => {
    stopped = true
    clear()
    events.removeEventListener?.('online', join)
    events.removeEventListener?.('offline', offline)
    if (!current?.retiring) return retire(current)
  }
}
