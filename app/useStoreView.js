'use client'

import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'

// Existing checkout and auth callbacks read form elements immediately after navigation.
export function useStoreView(name, initial) {
  const [view, setView] = useState(initial)
  useLayoutEffect(() => {
    const update = event => flushSync(() => setView(event.detail))
    const type = 'kez:' + name
    window.addEventListener(type, update)
    return () => window.removeEventListener(type, update)
  }, [name])
  return view
}
