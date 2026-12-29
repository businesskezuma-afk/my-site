// One exported page per document. Only mounted controls register initial values.
const fields = new Map()
const listeners = new Map()
const defaults = new Map()
const empty = Object.freeze({})

export const read = id => fields.get(id) || empty
export const registered = id => defaults.has(id)
export function subscribeField(id, notify) {
  if (!listeners.has(id)) listeners.set(id,new Set())
  const group = listeners.get(id)
  group.add(notify)
  return () => {
    group.delete(notify)
    if (!group.size) listeners.delete(id)
  }
}
export function patch(id, changes) {
  if ('value' in changes)changes={...changes,value:String(changes.value??'')}
  fields.set(id,{...read(id),...changes})
  listeners.get(id)?.forEach(notify => notify())
}
export function set(id, prop, value) {
  patch(id,{[prop]:value})
  return value
}
export function register(id, form, initial) {
  defaults.set(id,{form,initial})
  if (!fields.has(id)) patch(id,initial)
  return () => defaults.delete(id)
}
export function resetFormFields(form) {
  for (const [id, entry] of defaults) {
    if (entry.form !== form) continue
    const state=read(id)
    patch(id,{...entry.initial,custom:false,...state.resetValues,revision:(state.revision||0)+1})
  }
}
export function stepStock(delta) {
  const {value,min=0}=read('stockCount')
  set('stockCount','value',String(Math.min(1000000,Math.max(+min,(Number(value)||0)+delta))))
}
