import {set} from './fields.js'

// View snapshots share the same React subscription mechanism as individual fields.
export function publishView(name, value) {
  set('view:'+name,'data',value)
}
