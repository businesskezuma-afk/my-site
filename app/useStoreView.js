'use client'

import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'

import { subscribe } from './services/views'

// Existing checkout and auth callbacks read form elements immediately after navigation.
export function useStoreView(name, initial) {
  const [view, setView] = useState(initial)
  useLayoutEffect(() => subscribe(name, value => flushSync(() => setView(value))), [name])
  return view
}
