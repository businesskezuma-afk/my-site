import mail from '../lib/transport.js'
export default {
  async fetch(request) {
    if(request.method!=='POST')return new Response(null,{status:405})
    return mail.dispatch(request)
  }
}
