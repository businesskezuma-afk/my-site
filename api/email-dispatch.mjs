import maintenance from '../lib/maintenance.cjs'
import mail from '../lib/transport.js'
export default {
  async fetch(request) {
    const paused=maintenance.response()
    if(paused)return paused
    if(request.method!=='POST')return new Response(null,{status:405})
    return mail.dispatch(request)
  }
}
