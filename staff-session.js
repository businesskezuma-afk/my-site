const { createClient } = supabase;
const supabaseUrl = 'https://ytrtivbepvpjbgdtuqrt.supabase.co';
const supabaseKey = 'sb_publishable_qWOJctjWQouOqSzjek73pw_FYz7MbyS';
// Only interrupt the opt-in lab chat. Auth and membership checks stay online.
const staffOutage=window.labSupport===true && !liveStore && location.search==='?chatTest=reconnect'
let staffLink='Online',staffSocket,staffAttempts=0
const staffTransport=staffOutage ? class extends WebSocket {
  constructor(...args){
    super(...args)
    staffSocket=this
    staffAttempts++
    if(staffLink!=='Online')this.close()
  }
} : undefined
const supabaseClient = window.labSupport ? labSupportClient(true,staffTransport) : marketplaceClient(createClient, supabaseUrl, supabaseKey, true);


window.staffChat = {
  network:staffOutage ? {
    get attempts(){return staffAttempts},
    change(mode){
      staffLink=mode
      if(mode!=='Online')staffSocket?.close()
    }
  } : null,
  authorized:()=>window.labSupport
    ? supabaseClient.rpc('kez_lab_staff',{op:'list'}).then(({data,error})=>!error&&Array.isArray(data),()=>false)
    : verifiedAdmin(supabaseClient,'support_admin'),
  call:payload=>staffOutage && staffLink==='Offline'
    ? Promise.reject(Error('Simulated staff chat outage'))
    : Support.call(payload),
  watch(refresh,onStatus){
    const channel=supabaseClient.channel('support:staff')
      .on('broadcast',{event:'refresh'},refresh).subscribe(onStatus)
    return ()=>supabaseClient.removeChannel(channel)
  }
}
