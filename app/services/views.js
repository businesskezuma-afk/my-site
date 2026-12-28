// Page-local subscriptions shared by the route controller and its React views.
const listeners = new Map()

export function subscribe(name, update) {
  if (!listeners.has(name)) listeners.set(name, new Set())
  const group = listeners.get(name)
  group.add(update)
  return () => {
    group.delete(update)
    if (!group.size) listeners.delete(name)
  }
}

export function publishView(name, value) {
  listeners.get(name)?.forEach(update => update(value))
}
